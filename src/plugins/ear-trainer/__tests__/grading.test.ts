import { describe, expect, it } from 'vitest';
import { createSpelledNote } from '../../../core/music-theory';
import {
  absorbAndCollectNote,
  deriveEarVisualState,
  gradeInstrumentSubmission,
  gradeOptionSubmission,
  resolveEffectiveClef,
} from '../grading';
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
});
