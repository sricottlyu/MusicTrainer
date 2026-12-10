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

/**
 * 创建跨插件通用的练习战绩与弱项熟练度管理服务
 */
export function createStatsService(storage: IStorageAdapter): IStatsService {
  const pluginItems = new Map<string, Record<string, KnowledgeItemStat>>();
  const sessionState = new Map<
    string,
    { currentStreak: number; bestStreak: number; totalAttempts: number; totalCorrect: number }
  >();
  const listeners = new Set<(pluginId: string) => void>();

  function ensurePluginInit(pluginId: string): void {
    if (!pluginItems.has(pluginId)) {
      pluginItems.set(pluginId, {});
    }
    if (!sessionState.has(pluginId)) {
      sessionState.set(pluginId, {
        currentStreak: 0,
        bestStreak: 0,
        totalAttempts: 0,
        totalCorrect: 0,
      });
    }
  }

  function notify(pluginId: string): void {
    for (const fn of listeners) {
      fn(pluginId);
    }
  }

  return {
    async hydratePlugin(pluginId: string): Promise<void> {
      ensurePluginInit(pluginId);
      const saved = await storage.readJson<PersistedPluginStats>('stats', pluginId);
      if (saved && saved.items) {
        pluginItems.set(pluginId, saved.items);
        const sess = sessionState.get(pluginId)!;
        sess.bestStreak = Math.max(sess.bestStreak, saved.bestStreak ?? 0);
        notify(pluginId);
      }
    },

    async recordAttempt(pluginId: string, itemId: string, isCorrect: boolean): Promise<void> {
      ensurePluginInit(pluginId);
      const items = pluginItems.get(pluginId)!;
      const prev: KnowledgeItemStat = items[itemId] ?? {
        itemId,
        attempts: 0,
        correctCount: 0,
        recentOutcomes: [],
        consecutiveWrong: 0,
        lastPracticedAt: 0,
      };

      const nextRecent = [...prev.recentOutcomes, isCorrect].slice(-RECENT_WINDOW_SIZE);
      items[itemId] = {
        itemId,
        attempts: prev.attempts + 1,
        correctCount: prev.correctCount + (isCorrect ? 1 : 0),
        recentOutcomes: nextRecent,
        consecutiveWrong: isCorrect ? 0 : prev.consecutiveWrong + 1,
        lastPracticedAt: Date.now(),
      };

      const sess = sessionState.get(pluginId)!;
      sess.totalAttempts += 1;
      if (isCorrect) {
        sess.totalCorrect += 1;
        sess.currentStreak += 1;
        sess.bestStreak = Math.max(sess.bestStreak, sess.currentStreak);
      } else {
        sess.currentStreak = 0;
      }

      await storage.writeJson<PersistedPluginStats>('stats', pluginId, {
        items,
        bestStreak: sess.bestStreak,
      });
      notify(pluginId);
    },

    getItemStatsMap(pluginId: string): Record<string, KnowledgeItemStat> {
      ensurePluginInit(pluginId);
      return { ...pluginItems.get(pluginId)! };
    },

    getSessionSummary(pluginId: string): PluginSessionSummary {
      ensurePluginInit(pluginId);
      const s = sessionState.get(pluginId)!;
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
