import { describe, expect, it } from 'vitest';
import {
  computeAdaptiveWeight,
  createMemoryStorageAdapter,
  createStatsService,
  selectAdaptiveItem,
  type IStorageAdapter,
  type KnowledgeItemStat,
} from '../index';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('core/stats-adaptive 弱项自适应与本地统计服务', () => {
  it('MemoryStorageAdapter 按命名空间隔离读写 JSON 数据', async () => {
    const storage = createMemoryStorageAdapter();
    expect(await storage.readJson('plugin-a', 'cfg')).toBeNull();

    await storage.writeJson('plugin-a', 'cfg', { level: 2 });
    expect(await storage.readJson('plugin-a', 'cfg')).toEqual({ level: 2 });
    expect(await storage.readJson('plugin-b', 'cfg')).toBeNull();
  });

  it('对高频答错与连错条目显著提升权重，并对低曝光条目赋予冷启动探索加成', () => {
    const mastered: KnowledgeItemStat = {
      itemId: 'interval:P8',
      attempts: 12,
      correctCount: 12,
      recentOutcomes: Array(12).fill(true),
      consecutiveWrong: 0,
      lastPracticedAt: 1000,
    };
    const weak: KnowledgeItemStat = {
      itemId: 'interval:m6',
      attempts: 10,
      correctCount: 3,
      recentOutcomes: [false, true, false, false, true, false, false, false, true, false],
      consecutiveWrong: 2,
      lastPracticedAt: 2000,
    };

    const wMastered = computeAdaptiveWeight(mastered);
    const wWeak = computeAdaptiveWeight(weak);
    const wColdStart = computeAdaptiveWeight(undefined);

    expect(wMastered).toBe(1);
    expect(wWeak).toBeGreaterThan(wMastered * 5);
    expect(wColdStart).toBeGreaterThan(wMastered * 2);

    // 抽样统计：弱项被抽中的次数应远高于已熟练项
    const statsMap = {
      'interval:P8': mastered,
      'interval:m6': weak,
    };
    let weakCount = 0;
    let state = 42;
    const rng = () => {
      state = (state * 1664525 + 1013904223) % 0x100000000;
      return state / 0x100000000;
    };

    for (let i = 0; i < 200; i++) {
      const picked = selectAdaptiveItem(['interval:P8', 'interval:m6'], statsMap, {
        mode: 'adaptive',
        rng,
      });
      if (picked === 'interval:m6') weakCount++;
    }
    expect(weakCount).toBeGreaterThan(150);
  });

  it('防连续重复约束：候选池 > 1 时不连续命中上一题；候选池 === 1 时安全放行不死循环 (Review Focus #5)', () => {
    for (let i = 0; i < 30; i++) {
      const picked = selectAdaptiveItem(['a', 'b'], {}, {
        mode: 'adaptive',
        lastItemId: 'a',
      });
      expect(picked).toBe('b');
    }

    // Review Focus #5：用户仅勾选 1 项做专项突破时，绝不死循环或抛错
    const single = selectAdaptiveItem(['interval:M3'], {}, {
      mode: 'adaptive',
      lastItemId: 'interval:M3',
    });
    expect(single).toBe('interval:M3');
  });

  it('StatsService 正确记录连对数、准确率并跨实例持久化还原', async () => {
    const storage = createMemoryStorageAdapter();
    const stats1 = createStatsService(storage);
    await stats1.hydratePlugin('ear-trainer');

    await stats1.recordAttempt('ear-trainer', 'interval:M3', true);
    await stats1.recordAttempt('ear-trainer', 'interval:P5', true);
    let summary = stats1.getSessionSummary('ear-trainer');
    expect(summary.currentStreak).toBe(2);
    expect(summary.totalAttempts).toBe(2);
    expect(summary.accuracy).toBe(1);

    await stats1.recordAttempt('ear-trainer', 'interval:m6', false);
    summary = stats1.getSessionSummary('ear-trainer');
    expect(summary.currentStreak).toBe(0);
    expect(summary.bestStreak).toBe(2);

    // 新建实例从同一存储恢复历史知识点熟练度
    const stats2 = createStatsService(storage);
    await stats2.hydratePlugin('ear-trainer');
    const itemMap = stats2.getItemStatsMap('ear-trainer');
    expect(itemMap['interval:m6'].consecutiveWrong).toBe(1);
    expect(itemMap['interval:M3'].correctCount).toBe(1);
  });

  it('启动后历史战绩尚未读取完成时作答，会等待 hydrate 完成再合并落盘，不覆盖旧战绩', async () => {
    const readDeferred = createDeferred<unknown>();
    const writtenSnapshots: Array<{ items: Record<string, KnowledgeItemStat>; bestStreak: number }> = [];
    const storage: IStorageAdapter = {
      async readJson<T>(): Promise<T | null> {
        return (await readDeferred.promise) as T | null;
      },
      async writeJson<T>(_ns: string, _key: string, value: T): Promise<void> {
        writtenSnapshots.push(JSON.parse(JSON.stringify(value)));
      },
    };

    const stats = createStatsService(storage);
    const hydratePromise = stats.hydratePlugin('ear-trainer');
    const recordPromise = stats.recordAttempt('ear-trainer', 'interval:M3', true);

    // 读取完成前会话统计已即时更新，但绝不抢先写盘覆盖旧记录
    expect(stats.getSessionSummary('ear-trainer').totalAttempts).toBe(1);
    expect(writtenSnapshots).toHaveLength(0);

    // 返回历史战绩（含同一知识点 interval:M3 与旧连对最高纪录）
    readDeferred.resolve({
      bestStreak: 7,
      items: {
        'interval:M3': {
          itemId: 'interval:M3',
          attempts: 4,
          correctCount: 2,
          recentOutcomes: [true, false, false, true],
          consecutiveWrong: 0,
          lastPracticedAt: 100,
        },
        'interval:P5': {
          itemId: 'interval:P5',
          attempts: 3,
          correctCount: 3,
          recentOutcomes: [true, true, true],
          consecutiveWrong: 0,
          lastPracticedAt: 200,
        },
      },
    });

    await Promise.all([hydratePromise, recordPromise]);
    expect(writtenSnapshots).toHaveLength(1);
    expect(writtenSnapshots[0].bestStreak).toBe(7);
    expect(writtenSnapshots[0].items['interval:P5'].attempts).toBe(3);
    expect(writtenSnapshots[0].items['interval:M3'].attempts).toBe(5);
    expect(writtenSnapshots[0].items['interval:M3'].correctCount).toBe(3);
    expect(stats.getSessionSummary('ear-trainer').bestStreak).toBe(7);
  });

  it('未显式调用 hydratePlugin 直接记分时仍会先读取磁盘历史并保留旧数据', async () => {
    const storage = createMemoryStorageAdapter();
    await storage.writeJson('stats', 'ear-trainer', {
      bestStreak: 5,
      items: {
        'chord:maj': {
          itemId: 'chord:maj',
          attempts: 2,
          correctCount: 1,
          recentOutcomes: [true, false],
          consecutiveWrong: 1,
          lastPracticedAt: 50,
        },
      },
    });

    const stats = createStatsService(storage);
    await stats.recordAttempt('ear-trainer', 'chord:min', true);

    const saved = await storage.readJson<{
      bestStreak: number;
      items: Record<string, KnowledgeItemStat>;
    }>('stats', 'ear-trainer');
    expect(saved?.bestStreak).toBe(5);
    expect(saved?.items['chord:maj'].attempts).toBe(2);
    expect(saved?.items['chord:min'].attempts).toBe(1);
  });

  it('连续并发调用 recordAttempt 时写盘严格 FIFO 串行，不发生重叠覆盖', async () => {
    const writeGates = [createDeferred<void>(), createDeferred<void>()];
    let writeStartCount = 0;
    let activeWrites = 0;
    let maxConcurrentWrites = 0;
    let diskState: { items: Record<string, KnowledgeItemStat>; bestStreak: number } | null = null;
    const readDisk = () => diskState;

    const storage: IStorageAdapter = {
      async readJson<T>(): Promise<T | null> {
        return diskState as T | null;
      },
      async writeJson<T>(_ns: string, _key: string, value: T): Promise<void> {
        const idx = writeStartCount++;
        activeWrites += 1;
        maxConcurrentWrites = Math.max(maxConcurrentWrites, activeWrites);
        await writeGates[idx].promise;
        diskState = JSON.parse(JSON.stringify(value));
        activeWrites -= 1;
      },
    };

    const stats = createStatsService(storage);
    const p1 = stats.recordAttempt('ear-trainer', 'interval:M3', true);
    const p2 = stats.recordAttempt('ear-trainer', 'interval:m6', false);

    // 给微任务一点时间推进队列，确保第一笔写盘开始时第二笔尚未抢跑
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(writeStartCount).toBe(1);

    writeGates[0].resolve();
    await p1;
    await Promise.resolve();
    await Promise.resolve();
    expect(writeStartCount).toBe(2);

    writeGates[1].resolve();
    await p2;

    const finalDisk = readDisk();
    expect(maxConcurrentWrites).toBe(1);
    expect(finalDisk?.items['interval:M3'].attempts).toBe(1);
    expect(finalDisk?.items['interval:m6'].attempts).toBe(1);
  });

  it('历史读取临时失败时不覆写磁盘，存储恢复后重试可正常合并', async () => {
    let shouldFailRead = true;
    let writeCalls = 0;
    const diskState: { bestStreak: number; items: Record<string, KnowledgeItemStat> } = {
      bestStreak: 4,
      items: {
        'interval:P4': {
          itemId: 'interval:P4',
          attempts: 3,
          correctCount: 2,
          recentOutcomes: [true, false, true],
          consecutiveWrong: 0,
          lastPracticedAt: 10,
        },
      },
    };

    const storage: IStorageAdapter = {
      async readJson<T>(): Promise<T | null> {
        if (shouldFailRead) {
          throw new Error('disk busy');
        }
        return JSON.parse(JSON.stringify(diskState)) as T;
      },
      async writeJson<T>(_ns: string, _key: string, value: T): Promise<void> {
        writeCalls += 1;
        Object.assign(diskState, JSON.parse(JSON.stringify(value)));
      },
    };

    const stats = createStatsService(storage);
    await expect(stats.recordAttempt('ear-trainer', 'interval:M3', true)).rejects.toThrow('disk busy');
    expect(writeCalls).toBe(0);

    shouldFailRead = false;
    await stats.recordAttempt('ear-trainer', 'interval:P8', true);
    expect(writeCalls).toBe(1);
    expect(diskState.items['interval:P4'].attempts).toBe(3);
    expect(diskState.items['interval:P8'].attempts).toBe(1);
  });
});
