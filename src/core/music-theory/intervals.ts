import { INTERVAL_SPECS, NATURAL_STEP_SEMITONES, NOTE_STEPS } from './constants';
import { createSpelledNote, midiToDefaultSpelledNote } from './notes';
import type { AlterValue, SpelledNote } from './types';

/**
 * 根据音程的“自然度数跨度 + 物理半音跨度”严格推算目标音符拼写
 * 例如：D4 上行 M3（跨 2 个字母、4 个半音）-> 严格生成 F#4 而非 Gb4
 */
export function transposeByInterval(
  root: SpelledNote,
  intervalId: string,
  direction: 'up' | 'down' = 'up'
): SpelledNote {
  const spec = INTERVAL_SPECS[intervalId];
  if (!spec) {
    throw new Error(`未知的音程 ID: ${intervalId}`);
  }

  const sign = direction === 'up' ? 1 : -1;
  const targetMidi = root.midi + sign * spec.semitones;

  const rootStepIndex = NOTE_STEPS.indexOf(root.step);
  const rawTargetIndex = rootStepIndex + sign * spec.diatonicSteps;
  const octaveShift = Math.floor(rawTargetIndex / 7);
  const wrappedStepIndex = ((rawTargetIndex % 7) + 7) % 7;

  const targetStep = NOTE_STEPS[wrappedStepIndex];
  const targetOctave = root.octave + octaveShift;
  const naturalMidi = (targetOctave + 1) * 12 + NATURAL_STEP_SEMITONES[targetStep];
  const neededAlter = targetMidi - naturalMidi;

  // 若极端转调超出重升/重降范围 [-2, +2]，安全退化为等音规范拼写，避免产生三升/三降非法记谱
  if (neededAlter < -2 || neededAlter > 2) {
    return midiToDefaultSpelledNote(targetMidi, direction === 'down');
  }

  return createSpelledNote(targetStep, neededAlter as AlterValue, targetOctave);
}
