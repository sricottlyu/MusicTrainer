import { describe, expect, it } from 'vitest';
import { createSpelledNote } from '../../../core/music-theory';
import {
  absorbAndCollectNote,
  deriveEarVisualState,
  gradeInstrumentSubmission,
  gradeOptionSubmission,
  isUnisonPossible,
  resolveEffectiveClef,
} from '../grading';
import { DEFAULT_NEXT_SETTINGS } from '../presets';
import { generateEarQuestion } from '../question-generator';
import type { GeneratedEarQuestion } from '../types';

const sampleIntervalDown: GeneratedEarQuestion = {
  questionIndex: 1,
  mode: 'interval',
  keyId: 'C_major',
  knowledgeItemId: 'interval:M3',
  direction: 'down',
  rootNote: createSpelledNote('G', 0, 4), // 67
  targetNotes: [createSpelledNote('G', 0, 4), createSpelledNote('E', -1, 4)], // [67, 63]
  correctOptionId: 'M3',
  correctLabelZh: '大三度 · 下行',
  options: [
    { id: 'M3', label: '大三度', previewNotes: [createSpelledNote('G', 0, 4), createSpelledNote('E', -1, 4)] },
    { id: 'm3', label: '小三度', previewNotes: [createSpelledNote('G', 0, 4), createSpelledNote('E', 0, 4)] },
  ],
};

const sampleChord: GeneratedEarQuestion = {
  questionIndex: 2,
  mode: 'chord',
  keyId: 'C_major',
  knowledgeItemId: 'chord:maj',
  rootNote: createSpelledNote('C', 0, 4), // 60
  targetNotes: [
    createSpelledNote('C', 0, 4), // 60
    createSpelledNote('E', 0, 4), // 64
    createSpelledNote('G', 0, 4), // 67
  ],
  correctOptionId: 'maj',
  correctLabelZh: 'C 大三和弦',
  options: [],
};

describe('ear-trainer 纯函数判分与高亮推导 (grading)', () => {
  it('开启提示根音时智能吸收重复根音（含不同八度同音级），仅统计剩余构成音', () => {
    const abs = absorbAndCollectNote([], 60, sampleChord, true, false);
    expect(abs.status).toBe('absorbed-root');

    const absOctave = absorbAndCollectNote([], 72, sampleChord, true, false);
    expect(absOctave.status).toBe('absorbed-root');

    const first = absorbAndCollectNote([], 64, sampleChord, true, false);
    expect(first.status).toBe('collecting');
    expect(first.nextList).toEqual([64]);

    const ready = absorbAndCollectNote(first.nextList, 67, sampleChord, true, false);
    expect(ready.status).toBe('ready');
    if (ready.status === 'ready') {
      expect(gradeInstrumentSubmission(sampleChord, ready.submittedMidis)).toBe(true);
    }
  });

  it('支持音程/和弦判分与选项按钮判分', () => {
    expect(gradeInstrumentSubmission(sampleIntervalDown, [63, 67])).toBe(true);
    expect(gradeInstrumentSubmission(sampleIntervalDown, [62, 67])).toBe(false);
    // 和弦按音级集合匹配，跨八度转位也可判对
    expect(gradeInstrumentSubmission(sampleChord, [72, 64, 55])).toBe(true);

    expect(gradeOptionSubmission(sampleIntervalDown, 'M3')?.isCorrect).toBe(true);
    expect(gradeOptionSubmission(sampleIntervalDown, 'm3')?.isCorrect).toBe(false);
    expect(gradeOptionSubmission(sampleIntervalDown, 'unknown')).toBeNull();
  });

  it('推导钢琴/指板/五线谱高亮状态及自动谱号策略', () => {
    const answering = deriveEarVisualState(sampleIntervalDown, true, null, [64]);
    expect(answering.midiHighlights[67]).toBe('reference');
    expect(answering.midiHighlights[64]).toBe('selected');

    const wrongFb = deriveEarVisualState(
      sampleIntervalDown,
      true,
      { isCorrect: false, userMidis: [67, 64] },
      [64]
    );
    expect(wrongFb.midiHighlights[64]).toBe('wrong');
    expect(wrongFb.midiHighlights[63]).toBe('correct');
    expect(wrongFb.midiHighlights[67]).toBe('correct');

    expect(resolveEffectiveClef('auto', 'piano')).toBe('grand');
    expect(resolveEffectiveClef('auto', 'electric-distortion')).toBe('treble_8vb');
    expect(resolveEffectiveClef('bass', 'electric-clean')).toBe('bass');
  });

  it('纯一度候选池下关闭根音提示时允许连续输入同音提交，且不泄露隐藏答案', () => {
    const unisonQuestion: GeneratedEarQuestion = {
      questionIndex: 3,
      mode: 'interval',
      keyId: 'C_major',
      knowledgeItemId: 'interval:P1',
      direction: 'up',
      rootNote: createSpelledNote('C', 0, 4), // 60
      targetNotes: [createSpelledNote('C', 0, 4), createSpelledNote('C', 0, 4)],
      correctOptionId: 'P1',
      correctLabelZh: '纯一度',
      options: [
        { id: 'P1', label: '纯一度', previewNotes: [createSpelledNote('C', 0, 4), createSpelledNote('C', 0, 4)] },
        { id: 'M3', label: '大三度', previewNotes: [createSpelledNote('C', 0, 4), createSpelledNote('E', 0, 4)] },
      ],
    };

    expect(isUnisonPossible(unisonQuestion)).toBe(true);

    // 屏幕点击（allowToggleDeselect = true）连续按两次 C4 必须提交纯一度并判对
    const screenFirst = absorbAndCollectNote([], 60, unisonQuestion, false, true);
    expect(screenFirst).toEqual({ status: 'collecting', nextList: [60] });
    const screenSecond = absorbAndCollectNote(screenFirst.nextList, 60, unisonQuestion, false, true);
    expect(screenSecond).toEqual({ status: 'ready', nextList: [60, 60], submittedMidis: [60, 60] });
    if (screenSecond.status === 'ready') {
      expect(gradeInstrumentSubmission(unisonQuestion, screenSecond.submittedMidis)).toBe(true);
    }

    // MIDI/键盘（allowToggleDeselect = false）同样支持连续两次同音提交
    const midiSecond = absorbAndCollectNote([60], 60, unisonQuestion, false, false);
    expect(midiSecond).toEqual({ status: 'ready', nextList: [60, 60], submittedMidis: [60, 60] });

    // 候选池包含 P1 但正确答案是 M3 时，仍允许用户提交错误的纯一度猜测，不泄露答案
    const nonUnisonWithP1Option: GeneratedEarQuestion = {
      ...unisonQuestion,
      knowledgeItemId: 'interval:M3',
      targetNotes: [createSpelledNote('C', 0, 4), createSpelledNote('E', 0, 4)],
      correctOptionId: 'M3',
    };
    expect(isUnisonPossible(nonUnisonWithP1Option)).toBe(true);
    const wrongGuess = absorbAndCollectNote([60], 60, nonUnisonWithP1Option, false, true);
    expect(wrongGuess).toEqual({ status: 'ready', nextList: [60, 60], submittedMidis: [60, 60] });
    if (wrongGuess.status === 'ready') {
      expect(gradeInstrumentSubmission(nonUnisonWithP1Option, wrongGuess.submittedMidis)).toBe(false);
    }

    // 候选池不含 P1 时维持原反选/去重语义
    expect(isUnisonPossible(sampleIntervalDown)).toBe(false);
    expect(absorbAndCollectNote([67], 67, sampleIntervalDown, false, true)).toEqual({
      status: 'deselected',
      nextList: [],
    });
    expect(absorbAndCollectNote([67], 67, sampleIntervalDown, false, false)).toEqual({
      status: 'duplicate',
      nextList: [67],
    });
  });

  it('和弦模式下按音级去重防重八度占槽，且转位/跨八度反馈不把正确音标红', () => {
    // 非根音跨八度重复（如 E4 后再按 E5）按 duplicate 拦截，避免提前占满和弦槽位
    expect(absorbAndCollectNote([64], 76, sampleChord, true, false)).toEqual({
      status: 'duplicate',
      nextList: [64],
    });
    // 精确同键在屏幕点击时仍支持反选取消
    expect(absorbAndCollectNote([64], 64, sampleChord, true, true)).toEqual({
      status: 'deselected',
      nextList: [],
    });

    // 答对但使用跨八度转位排列 [C5, E4, G3] -> 全部标绿、零标红
    const correctInversionFb = deriveEarVisualState(
      sampleChord,
      false,
      { isCorrect: true, userMidis: [72, 64, 55] },
      []
    );
    expect(Object.values(correctInversionFb.midiHighlights)).not.toContain('wrong');
    expect(correctInversionFb.staffNotes.some((n) => n.status === 'wrong')).toBe(false);
    for (const midi of [72, 64, 55, 60, 67]) {
      expect(correctInversionFb.midiHighlights[midi]).toBe('correct');
    }

    // 部分音级错误 [C5, Eb4, G3] -> 仅 Eb4(63) 标红，C5 与 G3 保持绿色
    const partialWrongFb = deriveEarVisualState(
      sampleChord,
      false,
      { isCorrect: false, userMidis: [72, 63, 55] },
      []
    );
    expect(partialWrongFb.midiHighlights[63]).toBe('wrong');
    expect(partialWrongFb.midiHighlights[72]).toBe('correct');
    expect(partialWrongFb.midiHighlights[55]).toBe('correct');
    expect(partialWrongFb.staffNotes.filter((n) => n.status === 'wrong')).toHaveLength(1);

    // 同一错误音在纯一度中重复输入 [D4, D4] 时，五线谱仅推入一次错误音避免叠音
    const dupWrongFb = deriveEarVisualState(
      {
        ...sampleIntervalDown,
        knowledgeItemId: 'interval:P1',
        targetNotes: [createSpelledNote('C', 0, 4), createSpelledNote('C', 0, 4)],
        correctOptionId: 'P1',
      },
      false,
      { isCorrect: false, userMidis: [62, 62] },
      []
    );
    expect(dupWrongFb.staffNotes.filter((n) => n.status === 'wrong')).toHaveLength(1);

    // 开启转位出题后，选项按钮 previewNotes 与目标转位一致，选对时零标红
    const seq = [0, 0, 0.2, 0.8]; // 触发第 2 转位
    let idx = 0;
    const invertedQ = generateEarQuestion(
      1,
      { ...DEFAULT_NEXT_SETTINGS, mode: 'chord', allowInversions: true },
      {},
      null,
      () => seq[idx++ % seq.length]
    );
    const optRes = gradeOptionSubmission(invertedQ, invertedQ.correctOptionId);
    expect(optRes?.isCorrect).toBe(true);
    const optFb = deriveEarVisualState(
      invertedQ,
      false,
      { isCorrect: true, selectedOptionId: invertedQ.correctOptionId, userMidis: optRes!.userMidis },
      []
    );
    expect(Object.values(optFb.midiHighlights)).not.toContain('wrong');
    expect(optFb.staffNotes.some((n) => n.status === 'wrong')).toBe(false);
  });
});
