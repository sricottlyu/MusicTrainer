import { buildChord } from './chords';
import { FLAT_ORDER, KEY_SIGNATURE_SPECS, SHARP_ORDER } from './constants';
import { transposeByInterval } from './intervals';
import { createSpelledNote, midiToDefaultSpelledNote } from './notes';
import type { AccidentalSymbol, AlterValue, NoteStep, SpelledNote } from './types';

const MAJOR_SCALE_INTERVALS = ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'] as const;
const MINOR_SCALE_INTERVALS = ['P1', 'M2', 'm3', 'P4', 'P5', 'm6', 'm7'] as const;

const SOLFEGE_BY_SEMITONE_SHARP = [
  '1', '#1', '2', '#2', '3', '4', '#4', '5', '#5', '6', 'b7', '7',
] as const;

const SOLFEGE_BY_SEMITONE_FLAT = [
  '1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7',
] as const;

const keySignatureAltersCache = new Map<string, Readonly<Record<NoteStep, AlterValue>>>();
const scaleNotesCache = new Map<string, readonly SpelledNote[]>();

/**
 * 获取指定五度圈升降数对应的 7 个基本音级调号默认变音表（内置缓存并返还拷贝防止外部误改）
 */
export function getKeySignatureStepAlters(keyId: string): Record<NoteStep, AlterValue> {
  const key = KEY_SIGNATURE_SPECS[keyId] ?? KEY_SIGNATURE_SPECS.C_major;
  const cached = keySignatureAltersCache.get(key.id);
  if (cached) {
    return { ...cached };
  }

  const map: Record<NoteStep, AlterValue> = {
    C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0,
  };

  if (key.fifths > 0) {
    for (let i = 0; i < Math.min(key.fifths, 7); i++) {
      map[SHARP_ORDER[i]] = 1;
    }
  } else if (key.fifths < 0) {
    for (let i = 0; i < Math.min(Math.abs(key.fifths), 7); i++) {
      map[FLAT_ORDER[i]] = -1;
    }
  }
  keySignatureAltersCache.set(key.id, map);
  return { ...map };
}

/**
 * 生成指定调号在给定起始八度下的 7 个自然音阶音符（内置缓存加速高频查表）
 */
export function getScaleNotes(keyId: string, octave = 4): SpelledNote[] {
  const key = KEY_SIGNATURE_SPECS[keyId];
  if (!key) {
    throw new Error(`未知的调号 ID: ${keyId}`);
  }
  const cacheKey = `${key.id}:${octave}`;
  const cached = scaleNotesCache.get(cacheKey);
  if (cached) {
    return [...cached];
  }
  const tonic = createSpelledNote(key.tonic, key.tonicAlter, octave);
  const intervals = key.mode === 'major' ? MAJOR_SCALE_INTERVALS : MINOR_SCALE_INTERVALS;
  const result = intervals.map((iv) => transposeByInterval(tonic, iv, 'up'));
  scaleNotesCache.set(cacheKey, result);
  return [...result];
}

/**
 * 计算某个音符在指定调号下是否必须在五线谱上显式绘制临时变音记号（含自然还原号 'n'）
 */
export function getRequiredAccidentalForKey(
  note: SpelledNote,
  keyId: string
): AccidentalSymbol | null {
  const stepAlters = getKeySignatureStepAlters(keyId);
  const impliedAlter = stepAlters[note.step];
  if (note.alter === impliedAlter) {
    return null;
  }
  switch (note.alter) {
    case -2:
      return 'bb';
    case -1:
      return 'b';
    case 0:
      return 'n';
    case 1:
      return '#';
    case 2:
      return '##';
  }
}

/**
 * 在指定调性语境下将物理 MIDI 音高转换为符合该调号习惯的规范 SpelledNote
 * （若命中调内音级则严格采用调内音拼写；若为调外变化音则按该调升降倾向拼写）
 */
export function midiToSpelledNoteInKey(midi: number, keyId: string): SpelledNote {
  const key = KEY_SIGNATURE_SPECS[keyId] ?? KEY_SIGNATURE_SPECS.C_major;
  const approxOctave = Math.floor(midi / 12) - 1;

  // 在相邻八度搜索是否恰好命中调内自然音级，保证 Cb/B# 等跨八度边界调内音也能精确命中
  for (const oct of [approxOctave - 1, approxOctave, approxOctave + 1]) {
    const scaleNotes = getScaleNotes(key.id, oct);
    const hit = scaleNotes.find((n) => n.midi === midi);
    if (hit) {
      return hit;
    }
  }

  return midiToDefaultSpelledNote(midi, key.fifths < 0);
}

/**
 * 计算某个物理 MIDI 音高在指定调性下的首调简谱唱名标签（如 '1', '3', 'b7', '#4'）
 */
export function getSolfegeLabel(midi: number, keyId: string): string {
  const key = KEY_SIGNATURE_SPECS[keyId] ?? KEY_SIGNATURE_SPECS.C_major;
  const tonicNote = createSpelledNote(key.tonic, key.tonicAlter, 4);
  const relSemitone = (((midi - tonicNote.midi) % 12) + 12) % 12;
  const table = key.fifths < 0 ? SOLFEGE_BY_SEMITONE_FLAT : SOLFEGE_BY_SEMITONE_SHARP;
  return table[relSemitone];
}

/**
 * 构建用于建立相对音感调性感的 I - IV - V - I 标准终止式和弦序列
 */
export function buildCadenceProgression(keyId: string, baseOctave = 4): SpelledNote[][] {
  const key = KEY_SIGNATURE_SPECS[keyId] ?? KEY_SIGNATURE_SPECS.C_major;
  const tonic = createSpelledNote(key.tonic, key.tonicAlter, baseOctave);
  const subdominant = transposeByInterval(tonic, 'P4', 'up');
  const dominant = transposeByInterval(tonic, 'P5', 'up');

  if (key.mode === 'major') {
    return [
      buildChord(tonic, 'maj', 0),
      buildChord(subdominant, 'maj', 0),
      buildChord(dominant, 'maj', 0),
      buildChord(tonic, 'maj', 0),
    ];
  }

  return [
    buildChord(tonic, 'min', 0),
    buildChord(subdominant, 'min', 0),
    buildChord(dominant, 'maj', 0), // 和声小调属大三和弦提供清晰导音回归感
    buildChord(tonic, 'min', 0),
  ];
}
