import type { InstrumentId } from '../../core/audio-engine';
import { midiToSpelledNoteInKey } from '../../core/music-theory';
import type { StaffClefMode, StaffNoteItem, WidgetHighlightStatus } from '../../core/widgets';
import type { GeneratedEarQuestion, ImmediateViewSettings } from './types';

export interface EarFeedbackState {
  isCorrect: boolean;
  selectedOptionId?: string;
  userMidis: number[];
}

export function isRootHintActive(
  question: GeneratedEarQuestion,
  hintRootOnInstrument: boolean
): boolean {
  return question.mode !== 'single-note' && hintRootOnInstrument;
}

export function getRequiredNoteCount(
  question: GeneratedEarQuestion,
  hintRootOnInstrument: boolean
): number {
  if (question.mode === 'single-note') return 1;
  if (isRootHintActive(question, hintRootOnInstrument)) {
    return Math.max(1, question.targetNotes.length - 1);
  }
  return question.targetNotes.length;
}

export type CollectNoteResult =
  | { status: 'absorbed-root'; nextList: number[] }
  | { status: 'duplicate'; nextList: number[] }
  | { status: 'deselected'; nextList: number[] }
  | { status: 'collecting'; nextList: number[] }
  | { status: 'ready'; nextList: number[]; submittedMidis: number[] };

/**
 * 纯函数：处理乐器作答时的音符累积与重复根音智能吸收（Review Focus #3）
 */
export function absorbAndCollectNote(
  currentList: readonly number[],
  midi: number,
  question: GeneratedEarQuestion,
  hintRootOnInstrument: boolean,
  allowToggleDeselect: boolean
): CollectNoteResult {
  const hintingRoot = isRootHintActive(question, hintRootOnInstrument);
  const rootMidi = question.rootNote.midi;

  if (hintingRoot) {
    const isSameAsRoot =
      question.mode === 'chord'
        ? ((midi % 12) + 12) % 12 === ((rootMidi % 12) + 12) % 12
        : midi === rootMidi && question.correctOptionId !== 'P1';
    if (isSameAsRoot) {
      return { status: 'absorbed-root', nextList: [...currentList] };
    }
  }

  const existingIdx = currentList.indexOf(midi);
  if (existingIdx !== -1) {
    if (allowToggleDeselect) {
      return { status: 'deselected', nextList: currentList.filter((m) => m !== midi) };
    }
    return { status: 'duplicate', nextList: [...currentList] };
  }

  const nextList = [...currentList, midi];
  const requiredCount = getRequiredNoteCount(question, hintRootOnInstrument);

  if (nextList.length >= requiredCount) {
    const submittedMidis = hintingRoot ? [rootMidi, ...nextList] : [...nextList];
    return { status: 'ready', nextList, submittedMidis };
  }

  return { status: 'collecting', nextList };
}

/**
 * 纯函数：判定乐器作答（钢琴窗 / MIDI / 吉他指板）是否正确
 */
export function gradeInstrumentSubmission(
  question: GeneratedEarQuestion,
  submittedMidis: readonly number[]
): boolean {
  const targetMidis = question.targetNotes.map((n) => n.midi);

  if (question.mode === 'single-note') {
    return submittedMidis[0] === targetMidis[0];
  }

  if (question.mode === 'interval') {
    const subSorted = [...submittedMidis].sort((a, b) => a - b);
    const tgtSorted = [...targetMidis].sort((a, b) => a - b);
    return (
      subSorted.length === tgtSorted.length &&
      subSorted.every((val, idx) => val === tgtSorted[idx])
    );
  }

  // 和弦模式按音级集合 (Pitch Class Set) 匹配，兼容不同把位与手型排列
  const subPcs = new Set(submittedMidis.map((m) => ((m % 12) + 12) % 12));
  const tgtPcs = new Set(targetMidis.map((m) => ((m % 12) + 12) % 12));
  return subPcs.size === tgtPcs.size && [...tgtPcs].every((pc) => subPcs.has(pc));
}

/**
 * 纯函数：判定选择题按钮作答是否正确
 */
export function gradeOptionSubmission(
  question: GeneratedEarQuestion,
  optionId: string
): { isCorrect: boolean; userMidis: number[] } | null {
  const opt = question.options.find((o) => o.id === optionId);
  if (!opt) return null;
  return {
    isCorrect: optionId === question.correctOptionId,
    userMidis: opt.previewNotes.map((n) => n.midi),
  };
}

/**
 * 纯函数：推导当前题目下钢琴窗、指板与五线谱的统一语义高亮映射
 */
export function deriveEarVisualState(
  question: GeneratedEarQuestion,
  hintRootOnInstrument: boolean,
  feedback: EarFeedbackState | null,
  selectedMidis: readonly number[]
): { midiHighlights: Record<number, WidgetHighlightStatus>; staffNotes: StaffNoteItem[] } {
  const midiHighlights: Record<number, WidgetHighlightStatus> = {};
  const staffNotes: StaffNoteItem[] = [];
  const hintingRoot = isRootHintActive(question, hintRootOnInstrument);

  if (!feedback) {
    if (hintingRoot) {
      midiHighlights[question.rootNote.midi] = 'reference';
      staffNotes.push({ note: question.rootNote, status: 'reference' });
    }
    for (const m of selectedMidis) {
      midiHighlights[m] = 'selected';
      staffNotes.push({ note: midiToSpelledNoteInKey(m, question.keyId), status: 'selected' });
    }
  } else {
    const targetMidiSet = new Set(question.targetNotes.map((n) => n.midi));
    for (const m of feedback.userMidis) {
      if (!targetMidiSet.has(m)) {
        midiHighlights[m] = 'wrong';
        staffNotes.push({ note: midiToSpelledNoteInKey(m, question.keyId), status: 'wrong' });
      }
    }
    for (const n of question.targetNotes) {
      midiHighlights[n.midi] = 'correct';
      staffNotes.push({ note: n, status: 'correct' });
    }
  }

  return { midiHighlights, staffNotes };
}

/**
 * 计算五线谱当前使用的谱号：auto 下电吉他音色用 treble_8vb，钢琴用 grand 大谱表
 */
export function resolveEffectiveClef(
  policy: ImmediateViewSettings['staffClefPolicy'],
  activeInstrument: InstrumentId
): StaffClefMode {
  if (policy !== 'auto') return policy;
  return String(activeInstrument).startsWith('electric-') ? 'treble_8vb' : 'grand';
}
