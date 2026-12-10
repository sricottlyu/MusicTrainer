import type { DifficultyTier, ImmediateViewSettings, NextQuestionSettings } from './types';

export const INTERVAL_PRESETS: Readonly<Record<Exclude<DifficultyTier, 'custom'>, readonly string[]>> = {
  beginner: ['M2', 'm3', 'M3', 'P4', 'P5', 'P8'],
  intermediate: ['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'm6', 'M6', 'P8'],
  all: ['P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'],
};

export const CHORD_PRESETS: Readonly<Record<Exclude<DifficultyTier, 'custom'>, readonly string[]>> = {
  beginner: ['maj', 'min', 'power5'],
  intermediate: ['maj', 'min', 'power5', 'dim', 'aug', 'sus2', 'sus4'],
  all: ['maj', 'min', 'power5', 'dim', 'aug', 'sus2', 'sus4', 'dom7', 'maj7', 'min7', 'half-dim7'],
};

export const COMMON_KEY_IDS: readonly string[] = [
  'C_major',
  'G_major',
  'D_major',
  'F_major',
  'Bb_major',
  'A_minor',
  'E_minor',
];

export const RANGE_PRESETS: Readonly<Record<'piano_mid' | 'guitar_std', { minMidi: number; maxMidi: number; label: string }>> = {
  piano_mid: { minMidi: 48, maxMidi: 72, label: 'C3 ~ C5 (键盘常用)' },
  guitar_std: { minMidi: 40, maxMidi: 74, label: 'E2 ~ D5 (吉他常用)' },
};

export const DEFAULT_NEXT_SETTINGS: NextQuestionSettings = {
  mode: 'interval',
  difficulty: 'beginner',
  customIntervals: [...INTERVAL_PRESETS.beginner],
  customChords: [...CHORD_PRESETS.beginner],
  keyMode: 'C_major',
  rangePreset: 'piano_mid',
  allowDescending: false,
  allowInversions: false,
  referenceMode: 'cadence',
  selectionStrategy: 'adaptive',
};

export const DEFAULT_IMMEDIATE_SETTINGS: ImmediateViewSettings = {
  playMode: 'arpeggio-then-block',
  answerView: 'buttons',
  hintRootOnInstrument: true,
  showStaff: true,
  staffClefPolicy: 'auto',
  labelMode: 'note-name',
  showFretNumbers: true,
  autoAdvanceOnCorrect: true,
};

export function areNextSettingsEqual(a: NextQuestionSettings, b: NextQuestionSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
