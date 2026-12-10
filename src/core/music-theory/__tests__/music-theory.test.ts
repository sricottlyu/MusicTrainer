import { describe, expect, it } from 'vitest';
import {
  areEnharmonicEquivalent,
  buildCadenceProgression,
  buildChord,
  CHORD_QUALITY_SPECS,
  createSpelledNote,
  formatSpelledNote,
  getRequiredAccidentalForKey,
  getScaleNotes,
  getSolfegeLabel,
  INTERVAL_SPECS,
  isSameSpelling,
  KEY_SIGNATURE_SPECS,
  midiToSpelledNoteInKey,
  transposeByInterval,
} from '../index';

describe('core/music-theory 乐理计算内核', () => {
  it('区分等音异名的记谱拼写与物理 MIDI 音高 (F#4 vs Gb4)', () => {
    const c4 = createSpelledNote('C', 0, 4);
    const a4 = createSpelledNote('A', 0, 4);
    const fSharp4 = createSpelledNote('F', 1, 4);
    const gFlat4 = createSpelledNote('G', -1, 4);

    expect(c4.midi).toBe(60);
    expect(a4.midi).toBe(69);
    expect(fSharp4.midi).toBe(66);
    expect(gFlat4.midi).toBe(66);

    expect(formatSpelledNote(fSharp4)).toBe('F#4');
    expect(formatSpelledNote(gFlat4)).toBe('Gb4');
    expect(areEnharmonicEquivalent(fSharp4, gFlat4)).toBe(true);
    expect(isSameSpelling(fSharp4, gFlat4)).toBe(false);
  });

  it('按音程度数与半音数准确推算上行和下行拼写', () => {
    const d4 = createSpelledNote('D', 0, 4);
    const upMajor3 = transposeByInterval(d4, 'M3', 'up');
    expect(formatSpelledNote(upMajor3)).toBe('F#4');
    expect(upMajor3.midi).toBe(66);

    const a4 = createSpelledNote('A', 0, 4);
    const upMinor3 = transposeByInterval(a4, 'm3', 'up');
    expect(formatSpelledNote(upMinor3)).toBe('C5');
    expect(upMinor3.midi).toBe(72);

    const f4 = createSpelledNote('F', 0, 4);
    const downMajor3 = transposeByInterval(f4, 'M3', 'down');
    expect(formatSpelledNote(downMajor3)).toBe('Db4');
    expect(downMajor3.midi).toBe(61);

    // 验证 13 个核心音程全部具备定义
    const requiredIntervals = [
      'P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8',
    ];
    for (const id of requiredIntervals) {
      expect(INTERVAL_SPECS[id]).toBeDefined();
    }
  });

  it('支持三和弦、电吉他强五和弦 (power5)、七和弦构建以及和弦转位', () => {
    const c4 = createSpelledNote('C', 0, 4);
    const cMaj = buildChord(c4, 'maj');
    expect(cMaj.map((n) => formatSpelledNote(n))).toEqual(['C4', 'E4', 'G4']);

    const e3 = createSpelledNote('E', 0, 3);
    const ePower5 = buildChord(e3, 'power5');
    expect(ePower5.map((n) => formatSpelledNote(n))).toEqual(['E3', 'B3']);
    expect(ePower5.map((n) => n.midi)).toEqual([52, 59]);

    const g3 = createSpelledNote('G', 0, 3);
    const gDom7 = buildChord(g3, 'dom7');
    expect(gDom7.map((n) => formatSpelledNote(n))).toEqual(['G3', 'B3', 'D4', 'F4']);

    // 第一转位与第二转位应保持物理音高严格递增
    const cMajInv1 = buildChord(c4, 'maj', 1);
    expect(cMajInv1.map((n) => formatSpelledNote(n))).toEqual(['E4', 'G4', 'C5']);
    expect(cMajInv1.map((n) => n.midi)).toEqual([64, 67, 72]);

    const cMajInv2 = buildChord(c4, 'maj', 2);
    expect(cMajInv2.map((n) => formatSpelledNote(n))).toEqual(['G4', 'C5', 'E5']);
    expect(CHORD_QUALITY_SPECS['power5'].nameZh).toContain('强五');
  });

  it('准确推导各调号音阶与临时还原号抵消 (Review Focus #4)', () => {
    expect(Object.keys(KEY_SIGNATURE_SPECS).length).toBeGreaterThanOrEqual(15);

    const gScale = getScaleNotes('G_major', 4);
    expect(gScale.map((n) => formatSpelledNote(n))).toEqual([
      'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F#5',
    ]);

    // Review Focus #4：在 G 大调（调号自带 F#）下，F#4 无需临时记号，而自然 F4 必须显式返回还原号 'n'
    const fSharp4 = createSpelledNote('F', 1, 4);
    const fNatural4 = createSpelledNote('F', 0, 4);
    const cSharp4 = createSpelledNote('C', 1, 4);
    expect(getRequiredAccidentalForKey(fSharp4, 'G_major')).toBeNull();
    expect(getRequiredAccidentalForKey(fNatural4, 'G_major')).toBe('n');
    expect(getRequiredAccidentalForKey(cSharp4, 'G_major')).toBe('#');

    // 在 F 大调（调号自带 Bb）下，自然 B4 必须显式返回还原号 'n'
    const bFlat4 = createSpelledNote('B', -1, 4);
    const bNatural4 = createSpelledNote('B', 0, 4);
    expect(getRequiredAccidentalForKey(bFlat4, 'F_major')).toBeNull();
    expect(getRequiredAccidentalForKey(bNatural4, 'F_major')).toBe('n');
  });

  it('根据当前调号将物理 MIDI 转换为规范拼写、首调唱名，并生成 I-IV-V-I 调性终止式', () => {
    // MIDI 66 在 G_major 下应拼写为 F#4，在 Gb_major 下应拼写为 Gb4
    expect(formatSpelledNote(midiToSpelledNoteInKey(66, 'G_major'))).toBe('F#4');
    expect(formatSpelledNote(midiToSpelledNoteInKey(66, 'Gb_major'))).toBe('Gb4');

    // 首调唱名：G 大调下 G4(67)=1, B4(71)=3, F4(65)=b7
    expect(getSolfegeLabel(67, 'G_major')).toBe('1');
    expect(getSolfegeLabel(71, 'G_major')).toBe('3');
    expect(getSolfegeLabel(65, 'G_major')).toBe('b7');

    // 调性建立终止式 I - IV - V - I
    const cadence = buildCadenceProgression('C_major', 4);
    expect(cadence).toHaveLength(4);
    expect(cadence[0].map((n) => formatSpelledNote(n)).slice(0, 3)).toEqual(['C4', 'E4', 'G4']);
    expect(cadence[1][0].step).toBe('F');
    expect(cadence[2][0].step).toBe('G');
    expect(cadence[3][0].step).toBe('C');
  });
});
