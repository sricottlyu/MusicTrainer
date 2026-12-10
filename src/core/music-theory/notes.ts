import { NATURAL_STEP_SEMITONES } from './constants';
import type { AlterValue, NoteStep, SpelledNote } from './types';

const SHARP_DEFAULT_MAP: ReadonlyArray<{ step: NoteStep; alter: AlterValue }> = [
  { step: 'C', alter: 0 },
  { step: 'C', alter: 1 },
  { step: 'D', alter: 0 },
  { step: 'D', alter: 1 },
  { step: 'E', alter: 0 },
  { step: 'F', alter: 0 },
  { step: 'F', alter: 1 },
  { step: 'G', alter: 0 },
  { step: 'G', alter: 1 },
  { step: 'A', alter: 0 },
  { step: 'A', alter: 1 },
  { step: 'B', alter: 0 },
];

const FLAT_DEFAULT_MAP: ReadonlyArray<{ step: NoteStep; alter: AlterValue }> = [
  { step: 'C', alter: 0 },
  { step: 'D', alter: -1 },
  { step: 'D', alter: 0 },
  { step: 'E', alter: -1 },
  { step: 'E', alter: 0 },
  { step: 'F', alter: 0 },
  { step: 'G', alter: -1 },
  { step: 'G', alter: 0 },
  { step: 'A', alter: -1 },
  { step: 'A', alter: 0 },
  { step: 'B', alter: -1 },
  { step: 'B', alter: 0 },
];

/**
 * 创建标准拼写音符对象（同时锁定乐理拼写与物理 MIDI 编号）
 */
export function createSpelledNote(step: NoteStep, alter: AlterValue, octave: number): SpelledNote {
  const midi = (octave + 1) * 12 + NATURAL_STEP_SEMITONES[step] + alter;
  return { step, alter, octave, midi };
}

/**
 * 将变音偏移量转为记谱符号文本
 */
export function formatAlter(alter: AlterValue, unicode = false): string {
  switch (alter) {
    case -2:
      return unicode ? '𝄫' : 'bb';
    case -1:
      return unicode ? '♭' : 'b';
    case 0:
      return '';
    case 1:
      return unicode ? '♯' : '#';
    case 2:
      return unicode ? '𝄪' : '##';
  }
}

/**
 * 格式化完整音符名称（如 F#4, Gb4, C4）
 */
export function formatSpelledNote(note: SpelledNote, unicodeAccidental = false): string {
  return `${note.step}${formatAlter(note.alter, unicodeAccidental)}${note.octave}`;
}

/**
 * 仅格式化音级名称（不含八度，如 F#, Gb, C）
 */
export function formatPitchClass(note: SpelledNote, unicodeAccidental = false): string {
  return `${note.step}${formatAlter(note.alter, unicodeAccidental)}`;
}

/**
 * 判断两个音符是否为等音（物理发声完全相同）
 */
export function areEnharmonicEquivalent(a: SpelledNote, b: SpelledNote): boolean {
  return a.midi === b.midi;
}

/**
 * 判断两个音符是否拼写与八度完全一致
 */
export function isSameSpelling(a: SpelledNote, b: SpelledNote): boolean {
  return a.step === b.step && a.alter === b.alter && a.octave === b.octave;
}

/**
 * 将物理 MIDI 编号按默认升降偏好转换为 SpelledNote
 */
export function midiToDefaultSpelledNote(midi: number, preferFlats = false): SpelledNote {
  const pitchClass = ((midi % 12) + 12) % 12;
  const baseOctave = Math.floor(midi / 12) - 1;
  const entry = (preferFlats ? FLAT_DEFAULT_MAP : SHARP_DEFAULT_MAP)[pitchClass];
  return createSpelledNote(entry.step, entry.alter, baseOctave);
}

/**
 * 判断某个物理 MIDI 音高在钢琴上是否为黑键
 */
export function isBlackKeyMidi(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}
