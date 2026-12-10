import { describe, expect, it } from 'vitest';
import {
  computeAdaptiveWeight,
  createMemoryStorageAdapter,
  createStatsService,
  selectAdaptiveItem,
  type KnowledgeItemStat,
} from '../index';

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
});
