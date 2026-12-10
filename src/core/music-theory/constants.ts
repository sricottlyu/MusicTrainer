import type { ChordQualitySpec, IntervalSpec, KeySignatureSpec, NoteStep } from './types';

/** 七个自然基本音级顺序 */
export const NOTE_STEPS: readonly NoteStep[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

/** 自然音级在一个八度内相对 C 的半音偏移 */
export const NATURAL_STEP_SEMITONES: Readonly<Record<NoteStep, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/** 五度圈升号添加顺序与降号添加顺序 */
export const SHARP_ORDER: readonly NoteStep[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
export const FLAT_ORDER: readonly NoteStep[] = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

/** 标准音程表（包含 13 种练耳常用音程以及用于和弦拼写的增五、减五、减七度） */
export const INTERVAL_SPECS: Readonly<Record<string, IntervalSpec>> = {
  P1: { id: 'P1', nameZh: '纯一度', shortNameZh: '纯一', semitones: 0, diatonicSteps: 0 },
  m2: { id: 'm2', nameZh: '小二度', shortNameZh: '小二', semitones: 1, diatonicSteps: 1 },
  M2: { id: 'M2', nameZh: '大二度', shortNameZh: '大二', semitones: 2, diatonicSteps: 1 },
  m3: { id: 'm3', nameZh: '小三度', shortNameZh: '小三', semitones: 3, diatonicSteps: 2 },
  M3: { id: 'M3', nameZh: '大三度', shortNameZh: '大三', semitones: 4, diatonicSteps: 2 },
  P4: { id: 'P4', nameZh: '纯四度', shortNameZh: '纯四', semitones: 5, diatonicSteps: 3 },
  A4: { id: 'A4', nameZh: '增四度', shortNameZh: '增四', semitones: 6, diatonicSteps: 3 },
  TT: { id: 'TT', nameZh: '三全音 (增四/减五)', shortNameZh: '三全音', semitones: 6, diatonicSteps: 3 },
  d5: { id: 'd5', nameZh: '减五度', shortNameZh: '减五', semitones: 6, diatonicSteps: 4 },
  P5: { id: 'P5', nameZh: '纯五度', shortNameZh: '纯五', semitones: 7, diatonicSteps: 4 },
  A5: { id: 'A5', nameZh: '增五度', shortNameZh: '增五', semitones: 8, diatonicSteps: 4 },
  m6: { id: 'm6', nameZh: '小六度', shortNameZh: '小六', semitones: 8, diatonicSteps: 5 },
  M6: { id: 'M6', nameZh: '大六度', shortNameZh: '大六', semitones: 9, diatonicSteps: 5 },
  d7: { id: 'd7', nameZh: '减七度', shortNameZh: '减七', semitones: 9, diatonicSteps: 6 },
  m7: { id: 'm7', nameZh: '小七度', shortNameZh: '小七', semitones: 10, diatonicSteps: 6 },
  M7: { id: 'M7', nameZh: '大七度', shortNameZh: '大七', semitones: 11, diatonicSteps: 6 },
  P8: { id: 'P8', nameZh: '纯八度', shortNameZh: '纯八', semitones: 12, diatonicSteps: 7 },
};

/** 练耳默认对外展示的 13 个核心音程 ID 顺序 */
export const CORE_INTERVAL_IDS: readonly string[] = [
  'P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8',
];

/** 和弦性质规格表（含电吉他高频使用的强五和弦 power5） */
export const CHORD_QUALITY_SPECS: Readonly<Record<string, ChordQualitySpec>> = {
  maj: { id: 'maj', nameZh: '大三和弦', symbol: '', intervals: ['P1', 'M3', 'P5'] },
  min: { id: 'min', nameZh: '小三和弦', symbol: 'm', intervals: ['P1', 'm3', 'P5'] },
  power5: { id: 'power5', nameZh: '强五和弦 (Power 5)', symbol: '5', intervals: ['P1', 'P5'] },
  dim: { id: 'dim', nameZh: '减三和弦', symbol: 'dim', intervals: ['P1', 'm3', 'd5'] },
  aug: { id: 'aug', nameZh: '增三和弦', symbol: 'aug', intervals: ['P1', 'M3', 'A5'] },
  sus2: { id: 'sus2', nameZh: '挂二和弦 (sus2)', symbol: 'sus2', intervals: ['P1', 'M2', 'P5'] },
  sus4: { id: 'sus4', nameZh: '挂四和弦 (sus4)', symbol: 'sus4', intervals: ['P1', 'P4', 'P5'] },
  dom7: { id: 'dom7', nameZh: '属七和弦 (7)', symbol: '7', intervals: ['P1', 'M3', 'P5', 'm7'] },
  maj7: { id: 'maj7', nameZh: '大七和弦 (maj7)', symbol: 'maj7', intervals: ['P1', 'M3', 'P5', 'M7'] },
  min7: { id: 'min7', nameZh: '小七和弦 (m7)', symbol: 'm7', intervals: ['P1', 'm3', 'P5', 'm7'] },
  'half-dim7': { id: 'half-dim7', nameZh: '半减七和弦 (m7b5)', symbol: 'm7b5', intervals: ['P1', 'm3', 'd5', 'm7'] },
  dim7: { id: 'dim7', nameZh: '减七和弦 (dim7)', symbol: 'dim7', intervals: ['P1', 'm3', 'd5', 'd7'] },
};

/** 15 个标准大调调号与常用自然小调定义 */
export const KEY_SIGNATURE_SPECS: Readonly<Record<string, KeySignatureSpec>> = {
  C_major: { id: 'C_major', tonic: 'C', tonicAlter: 0, mode: 'major', fifths: 0, vexFlowKey: 'C', nameZh: 'C 大调 (无升降)' },
  G_major: { id: 'G_major', tonic: 'G', tonicAlter: 0, mode: 'major', fifths: 1, vexFlowKey: 'G', nameZh: 'G 大调 (1 升)' },
  D_major: { id: 'D_major', tonic: 'D', tonicAlter: 0, mode: 'major', fifths: 2, vexFlowKey: 'D', nameZh: 'D 大调 (2 升)' },
  A_major: { id: 'A_major', tonic: 'A', tonicAlter: 0, mode: 'major', fifths: 3, vexFlowKey: 'A', nameZh: 'A 大调 (3 升)' },
  E_major: { id: 'E_major', tonic: 'E', tonicAlter: 0, mode: 'major', fifths: 4, vexFlowKey: 'E', nameZh: 'E 大调 (4 升)' },
  B_major: { id: 'B_major', tonic: 'B', tonicAlter: 0, mode: 'major', fifths: 5, vexFlowKey: 'B', nameZh: 'B 大调 (5 升)' },
  'F#_major': { id: 'F#_major', tonic: 'F', tonicAlter: 1, mode: 'major', fifths: 6, vexFlowKey: 'F#', nameZh: 'F# 大调 (6 升)' },
  'C#_major': { id: 'C#_major', tonic: 'C', tonicAlter: 1, mode: 'major', fifths: 7, vexFlowKey: 'C#', nameZh: 'C# 大调 (7 升)' },
  F_major: { id: 'F_major', tonic: 'F', tonicAlter: 0, mode: 'major', fifths: -1, vexFlowKey: 'F', nameZh: 'F 大调 (1 降)' },
  Bb_major: { id: 'Bb_major', tonic: 'B', tonicAlter: -1, mode: 'major', fifths: -2, vexFlowKey: 'Bb', nameZh: 'Bb 大调 (2 降)' },
  Eb_major: { id: 'Eb_major', tonic: 'E', tonicAlter: -1, mode: 'major', fifths: -3, vexFlowKey: 'Eb', nameZh: 'Eb 大调 (3 降)' },
  Ab_major: { id: 'Ab_major', tonic: 'A', tonicAlter: -1, mode: 'major', fifths: -4, vexFlowKey: 'Ab', nameZh: 'Ab 大调 (4 降)' },
  Db_major: { id: 'Db_major', tonic: 'D', tonicAlter: -1, mode: 'major', fifths: -5, vexFlowKey: 'Db', nameZh: 'Db 大调 (5 降)' },
  Gb_major: { id: 'Gb_major', tonic: 'G', tonicAlter: -1, mode: 'major', fifths: -6, vexFlowKey: 'Gb', nameZh: 'Gb 大调 (6 降)' },
  Cb_major: { id: 'Cb_major', tonic: 'C', tonicAlter: -1, mode: 'major', fifths: -7, vexFlowKey: 'Cb', nameZh: 'Cb 大调 (7 降)' },
  A_minor: { id: 'A_minor', tonic: 'A', tonicAlter: 0, mode: 'minor', fifths: 0, vexFlowKey: 'Am', nameZh: 'A 小调 (无升降)' },
  E_minor: { id: 'E_minor', tonic: 'E', tonicAlter: 0, mode: 'minor', fifths: 1, vexFlowKey: 'Em', nameZh: 'E 小调 (1 升)' },
  D_minor: { id: 'D_minor', tonic: 'D', tonicAlter: 0, mode: 'minor', fifths: -1, vexFlowKey: 'Dm', nameZh: 'D 小调 (1 降)' },
};
