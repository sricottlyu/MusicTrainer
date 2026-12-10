/** 跨平台键值 JSON 持久化接口（彻底隔离 Electron IPC、浏览器 LocalStorage 与未来移动端存储） */
export interface IStorageAdapter {
  readJson<T>(namespace: string, key: string): Promise<T | null>;
  writeJson<T>(namespace: string, key: string, value: T): Promise<void>;
}

/** 单个知识点的累计与近期练习熟练度档案 */
export interface KnowledgeItemStat {
  itemId: string;
  attempts: number;
  correctCount: number;
  recentOutcomes: boolean[]; // 最近 12 次对错滑动窗口
  consecutiveWrong: number;
  lastPracticedAt: number;
}

/** 插件维度的会话连对与准确率摘要 */
export interface PluginSessionSummary {
  currentStreak: number;
  bestStreak: number;
  totalAttempts: number;
  totalCorrect: number;
  accuracy: number;
}

/** 统计与自适应数据管理服务接口 */
export interface IStatsService {
  hydratePlugin(pluginId: string): Promise<void>;
  recordAttempt(pluginId: string, itemId: string, isCorrect: boolean): Promise<void>;
  getItemStatsMap(pluginId: string): Record<string, KnowledgeItemStat>;
  getSessionSummary(pluginId: string): PluginSessionSummary;
  onStatsChange(listener: (pluginId: string) => void): () => void;
}
