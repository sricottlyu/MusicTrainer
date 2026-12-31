import type { InstrumentId } from '../../core/audio-engine';
import { midiToSpelledNoteInKey } from '../../core/music-theory';
import type { StaffClefMode, StaffNoteItem, WidgetHighlightStatus } from '../../core/widgets';
import type { GeneratedEarQuestion, ImmediateViewSettings } from './types';

export interface EarFeedbackState {
  isCorrect: boolean;
  selectedOptionId?: string;
  userMidis: number[];
}

type QuestionMatchUnit = 'exact-midi' | 'pitch-class';

interface QuestionMatchPolicy {
  unit: QuestionMatchUnit;
  allowRepeatedPitch: boolean;
  absorbRootWhenHinted: boolean;
}

/** 将物理 MIDI 音高归一化为 0~11 的音级 (Pitch Class) */
export function toPitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

function toMatchKey(midi: number, unit: QuestionMatchUnit): number {
  return unit === 'pitch-class' ? toPitchClass(midi) : midi;
}

/**
 * 判断当前题目的候选池是否包含纯一度 (P1)
 * 基于候选池而非正确答案本身判定，避免向玩家泄露隐藏答案
 */
export function isUnisonPossible(question: GeneratedEarQuestion): boolean {
  return (
    question.mode === 'interval' &&
    (question.correctOptionId === 'P1' || question.options.some((o) => o.id === 'P1'))
  );
}

export function isRootHintActive(
  question: GeneratedEarQuestion,
  hintRootOnInstrument: boolean
): boolean {
  return question.mode !== 'single-note' && hintRootOnInstrument;
}

/**
 * 统一解析当前题目的音符匹配策略，确保收集、判分与视觉反馈同源一致
 */
function resolveQuestionMatchPolicy(
  question: GeneratedEarQuestion,
  hintRootOnInstrument = false
): QuestionMatchPolicy {
  const unit: QuestionMatchUnit = question.mode === 'chord' ? 'pitch-class' : 'exact-midi';
  const hintingRoot = isRootHintActive(question, hintRootOnInstrument);
  return {
    unit,
    // 音程模式且候选池含纯一度、且未开启根音提示时，允许连续两次输入相同 MIDI 作为合法纯一度作答
    allowRepeatedPitch: !hintingRoot && isUnisonPossible(question),
    // 开启根音提示时，和弦按音级吸收重复根音；非纯一度音程按精确根音吸收以兼容 MIDI 齐奏 (Review Focus #3)
    absorbRootWhenHinted:
      hintingRoot && (question.mode === 'chord' || question.correctOptionId !== 'P1'),
  };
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
 * 纯函数：处理乐器作答时的音符累积、重复根音吸收与和弦重复音级去重
 */
export function absorbAndCollectNote(
  currentList: readonly number[],
  midi: number,
  question: GeneratedEarQuestion,
  hintRootOnInstrument: boolean,
  allowToggleDeselect: boolean
): CollectNoteResult {
  const hintingRoot = isRootHintActive(question, hintRootOnInstrument);
  const policy = resolveQuestionMatchPolicy(question, hintRootOnInstrument);
  const rootMidi = question.rootNote.midi;

  if (
    policy.absorbRootWhenHinted &&
    toMatchKey(midi, policy.unit) === toMatchKey(rootMidi, policy.unit)
  ) {
    return { status: 'absorbed-root', nextList: [...currentList] };
  }

  if (!policy.allowRepeatedPitch) {
    if (currentList.includes(midi)) {
      if (allowToggleDeselect) {
        return { status: 'deselected', nextList: currentList.filter((m) => m !== midi) };
      }
      return { status: 'duplicate', nextList: [...currentList] };
    }

    // 和弦按音级匹配，避免跨八度重复弹奏同一音级占满作答槽位
    if (
      policy.unit === 'pitch-class' &&
      currentList.some((m) => toPitchClass(m) === toPitchClass(midi))
    ) {
      return { status: 'duplicate', nextList: [...currentList] };
    }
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
  const policy = resolveQuestionMatchPolicy(question);
  const targetMidis = question.targetNotes.map((n) => n.midi);

  if (policy.unit === 'pitch-class') {
    // 和弦模式按音级集合 (Pitch Class Set) 匹配，兼容不同把位与手型排列
    const subPcs = new Set(submittedMidis.map(toPitchClass));
    const tgtPcs = new Set(targetMidis.map(toPitchClass));
    return subPcs.size === tgtPcs.size && [...tgtPcs].every((pc) => subPcs.has(pc));
  }

  const subSorted = [...submittedMidis].sort((a, b) => a - b);
  const tgtSorted = [...targetMidis].sort((a, b) => a - b);
  return (
    subSorted.length === tgtSorted.length &&
    subSorted.every((val, idx) => val === tgtSorted[idx])
  );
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
    const policy = resolveQuestionMatchPolicy(question);
    const targetKeys = new Set(question.targetNotes.map((n) => toMatchKey(n.midi, policy.unit)));
    const seenWrongMidis = new Set<number>();

    for (const m of feedback.userMidis) {
      if (targetKeys.has(toMatchKey(m, policy.unit))) {
        midiHighlights[m] = 'correct';
      } else {
        midiHighlights[m] = 'wrong';
        if (!seenWrongMidis.has(m)) {
          seenWrongMidis.add(m);
          staffNotes.push({ note: midiToSpelledNoteInKey(m, question.keyId), status: 'wrong' });
        }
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
