import type {
  IStatsService,
  IStorageAdapter,
  KnowledgeItemStat,
  PluginSessionSummary,
} from './types';

const RECENT_WINDOW_SIZE = 12;

interface PersistedPluginStats {
  items: Record<string, KnowledgeItemStat>;
  bestStreak: number;
}

interface PluginRuntimeState {
  items: Record<string, KnowledgeItemStat>;
  session: {
    currentStreak: number;
    bestStreak: number;
    totalAttempts: number;
    totalCorrect: number;
  };
  hydrated: boolean;
  hydrationPromise: Promise<void> | null;
  queueTail: Promise<void>;
}

/** 浅克隆知识点统计映射及滑动窗口数组，避免外部或异步持久化持有可变引用 */
function cloneItemsMap(
  items: Readonly<Record<string, KnowledgeItemStat>>
): Record<string, KnowledgeItemStat> {
  const cloned: Record<string, KnowledgeItemStat> = {};
  for (const [key, stat] of Object.entries(items)) {
    cloned[key] = {
      ...stat,
      recentOutcomes: [...stat.recentOutcomes],
    };
  }
  return cloned;
}

/**
 * 创建跨插件通用的练习战绩与弱项熟练度管理服务
 * 内置单飞 hydrate 保护与按插件串行 FIFO 持久化队列，防止冷启动或并发作答覆盖历史记录
 */
export function createStatsService(storage: IStorageAdapter): IStatsService {
  const pluginStates = new Map<string, PluginRuntimeState>();
  const listeners = new Set<(pluginId: string) => void>();

  function getOrCreateState(pluginId: string): PluginRuntimeState {
    let state = pluginStates.get(pluginId);
    if (!state) {
      state = {
        items: {},
        session: {
          currentStreak: 0,
          bestStreak: 0,
          totalAttempts: 0,
          totalCorrect: 0,
        },
        hydrated: false,
        hydrationPromise: null,
        queueTail: Promise.resolve(),
      };
      pluginStates.set(pluginId, state);
    }
    return state;
  }

  function notify(pluginId: string): void {
    for (const fn of listeners) {
      fn(pluginId);
    }
  }

  function ensureHydrated(pluginId: string): Promise<void> {
    const state = getOrCreateState(pluginId);
    if (state.hydrated) {
      return Promise.resolve();
    }
    if (state.hydrationPromise) {
      return state.hydrationPromise;
    }

    const promise = (async () => {
      try {
        const saved = await storage.readJson<PersistedPluginStats>('stats', pluginId);
        if (saved && saved.items && typeof saved.items === 'object') {
          state.items = cloneItemsMap(saved.items);
        }
        if (saved && typeof saved.bestStreak === 'number') {
          state.session.bestStreak = Math.max(state.session.bestStreak, saved.bestStreak);
        }
        state.hydrated = true;
        notify(pluginId);
      } catch (err) {
        // 读取失败时保持 hydrated = false 并清理飞行中句柄，严禁随后用空快照覆写磁盘历史
        state.hydrationPromise = null;
        throw err;
      }
    })();

    state.hydrationPromise = promise;
    return promise;
  }

  return {
    hydratePlugin(pluginId: string): Promise<void> {
      return ensureHydrated(pluginId);
    },

    recordAttempt(pluginId: string, itemId: string, isCorrect: boolean): Promise<void> {
      const state = getOrCreateState(pluginId);
      const attemptedAt = Date.now();

      // 会话统计立即更新以保证顶栏反馈零延迟
      state.session.totalAttempts += 1;
      if (isCorrect) {
        state.session.totalCorrect += 1;
        state.session.currentStreak += 1;
        state.session.bestStreak = Math.max(state.session.bestStreak, state.session.currentStreak);
      } else {
        state.session.currentStreak = 0;
      }
      notify(pluginId);

      // 历史读写按插件串行排队：必须先等待 hydrate 完成，再顺序合并并落盘
      const task = state.queueTail.then(async () => {
        await ensureHydrated(pluginId);

        const prev: KnowledgeItemStat = state.items[itemId] ?? {
          itemId,
          attempts: 0,
          correctCount: 0,
          recentOutcomes: [],
          consecutiveWrong: 0,
          lastPracticedAt: 0,
        };
        const nextRecent = [...prev.recentOutcomes, isCorrect].slice(-RECENT_WINDOW_SIZE);
        state.items[itemId] = {
          itemId,
          attempts: prev.attempts + 1,
          correctCount: prev.correctCount + (isCorrect ? 1 : 0),
          recentOutcomes: nextRecent,
          consecutiveWrong: isCorrect ? 0 : prev.consecutiveWrong + 1,
          lastPracticedAt: attemptedAt,
        };

        await storage.writeJson<PersistedPluginStats>('stats', pluginId, {
          items: cloneItemsMap(state.items),
          bestStreak: state.session.bestStreak,
        });
        notify(pluginId);
      });

      state.queueTail = task.catch(() => {});
      return task;
    },

    getItemStatsMap(pluginId: string): Record<string, KnowledgeItemStat> {
      return cloneItemsMap(getOrCreateState(pluginId).items);
    },

    getSessionSummary(pluginId: string): PluginSessionSummary {
      const s = getOrCreateState(pluginId).session;
      return {
        currentStreak: s.currentStreak,
        bestStreak: s.bestStreak,
        totalAttempts: s.totalAttempts,
        totalCorrect: s.totalCorrect,
        accuracy: s.totalAttempts > 0 ? s.totalCorrect / s.totalAttempts : 0,
      };
    },

    onStatsChange(listener: (pluginId: string) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
