import { CHORD_QUALITY_SPECS } from './constants';
import { transposeByInterval } from './intervals';
import { createSpelledNote } from './notes';
import type { SpelledNote } from './types';

/**
 * 根据根音、和弦性质与转位号构建和弦音符序列
 * @param root 根音 SpelledNote
 * @param qualityId 和弦性质 ID（如 'maj', 'min', 'power5', 'dom7'）
 * @param inversion 转位次数（0=原位，1=第一转位，2=第二转位...），转位后自动上翻低音保持物理 MIDI 严格递增
 */
export function buildChord(root: SpelledNote, qualityId: string, inversion = 0): SpelledNote[] {
  const spec = CHORD_QUALITY_SPECS[qualityId];
  if (!spec) {
    throw new Error(`未知的和弦性质 ID: ${qualityId}`);
  }

  const baseNotes = spec.intervals.map((intervalId) => transposeByInterval(root, intervalId, 'up'));
  const normalizedInversion = ((inversion % baseNotes.length) + baseNotes.length) % baseNotes.length;
  if (normalizedInversion === 0) {
    return baseNotes;
  }

  const rotated = [
    ...baseNotes.slice(normalizedInversion),
    ...baseNotes.slice(0, normalizedInversion),
  ];

  // 确保转位后的音符序列从低到高严格递增，符合真实键盘/指板转位声部排列
  const result: SpelledNote[] = [rotated[0]];
  for (let i = 1; i < rotated.length; i++) {
    let candidate = rotated[i];
    while (candidate.midi <= result[i - 1].midi) {
      candidate = createSpelledNote(candidate.step, candidate.alter, candidate.octave + 1);
    }
    result.push(candidate);
  }

  return result;
}
