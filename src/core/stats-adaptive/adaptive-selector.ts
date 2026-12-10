import type { KnowledgeItemStat } from './types';

/**
 * 计算单个候选知识点的自适应抽题权重
 * - 未练满 3 次的低曝光项赋予冷启动探索权重 (3.0)，确保新勾选项能尽快登场
 * - 已练习项按近期滑动错误率 e_i 与连错次数动态加权：w_i = 1 + 4 * e_i + 1.5 * min(consecutiveWrong, 4)
 */
export function computeAdaptiveWeight(stat: KnowledgeItemStat | undefined): number {
  if (!stat || stat.attempts === 0) {
    return 3.0;
  }

  const coldStartBonus = stat.attempts < 3 ? (3 - stat.attempts) * 0.75 : 0;
  const outcomes = stat.recentOutcomes;
  const correctRecent = outcomes.filter(Boolean).length;
  const recentAccuracy = outcomes.length > 0 ? correctRecent / outcomes.length : 1;
  const errorRate = 1 - recentAccuracy;

  const weight =
    1 + 4 * errorRate + 1.5 * Math.min(stat.consecutiveWrong, 4) + coldStartBonus;
  return weight;
}

export interface AdaptiveSelectOptions {
  mode: 'adaptive' | 'uniform';
  lastItemId?: string | null;
  rng?: () => number;
}

/**
 * 从当前激活题库池中按自适应权重或均匀分布抽取下一题知识点
 * - 当候选池大小 > 1 时自动排除上一题刚出过的知识点，避免连续重复变成机械背答案
 * - 当候选池大小 === 1（单知识点专项突破）时安全放行该唯一项，绝不死循环
 */
export function selectAdaptiveItem(
  items: readonly string[],
  statsMap: Readonly<Record<string, KnowledgeItemStat>>,
  options: AdaptiveSelectOptions
): string {
  if (items.length === 0) {
    throw new Error('题库候选池不能为空');
  }
  if (items.length === 1) {
    return items[0];
  }

  const rng = options.rng ?? Math.random;
  const eligible = options.lastItemId
    ? items.filter((id) => id !== options.lastItemId)
    : [...items];
  const candidates = eligible.length > 0 ? eligible : [...items];

  if (options.mode === 'uniform') {
    const idx = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
    return candidates[idx];
  }

  const weights = candidates.map((id) => computeAdaptiveWeight(statsMap[id]));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let cursor = rng() * totalWeight;

  for (let i = 0; i < candidates.length; i++) {
    cursor -= weights[i];
    if (cursor <= 0) {
      return candidates[i];
    }
  }
  return candidates[candidates.length - 1];
}
