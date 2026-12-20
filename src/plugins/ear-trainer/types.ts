import type { ChordPlayMode } from '../../core/audio-engine';
import type { SpelledNote } from '../../core/music-theory';
import type { PitchLabelMode, StaffClefMode } from '../../core/widgets';

export type EarTrainingMode = 'single-note' | 'interval' | 'chord';
export type DifficultyTier = 'beginner' | 'intermediate' | 'all' | 'custom';
export type ReferencePlayMode = 'cadence' | 'tonic-note' | 'a4' | 'none';
export type AnswerViewMode = 'buttons' | 'piano' | 'fretboard';
export type KeySelectionMode = 'C_major' | 'common_random' | 'all_random';
export type RangePresetId = 'piano_mid' | 'guitar_std';

/** 顺延至下一题生效的出题参数 (next-question) */
export interface NextQuestionSettings {
  mode: EarTrainingMode;
  difficulty: DifficultyTier;
  customIntervals: string[];
  customChords: string[];
  keyMode: KeySelectionMode;
  rangePreset: RangePresetId;
  allowDescending: boolean;
  allowInversions: boolean;
  referenceMode: ReferencePlayMode;
  selectionStrategy: 'adaptive' | 'uniform';
}

/** 当场立即生效的播放与交互视图参数 (immediate) */
export interface ImmediateViewSettings {
  playMode: ChordPlayMode;
  answerView: AnswerViewMode;
  hintRootOnInstrument: boolean;
  showStaff: boolean;
  staffClefPolicy: 'auto' | StaffClefMode;
  labelMode: PitchLabelMode;
  showFretNumbers: boolean;
  autoAdvanceOnCorrect: boolean;
}

export interface EarQuestionOption {
  id: string;
  label: string;
  subLabel?: string;
  previewNotes: SpelledNote[];
}

export interface GeneratedEarQuestion {
  questionIndex: number;
  mode: EarTrainingMode;
  keyId: string;
  knowledgeItemId: string; // 用于弱项自适应追踪，如 'interval:M3', 'chord:power5', 'note-pc:0'
  direction?: 'up' | 'down'; // 音程题播放方向（用于 preserveOrder 严格还原下行音程播音）
  rootNote: SpelledNote;
  targetNotes: SpelledNote[];
  correctOptionId: string;
  correctLabelZh: string;
  options: EarQuestionOption[];
}
