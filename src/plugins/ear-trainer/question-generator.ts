import {
  buildChord,
  CHORD_QUALITY_SPECS,
  formatPitchClass,
  formatSpelledNote,
  getScaleNotes,
  getSolfegeLabel,
  INTERVAL_SPECS,
  KEY_SIGNATURE_SPECS,
  midiToSpelledNoteInKey,
  transposeByInterval,
  type SpelledNote,
} from '../../core/music-theory';
import { selectAdaptiveItem, type KnowledgeItemStat } from '../../core/stats-adaptive';
import { CHORD_PRESETS, COMMON_KEY_IDS, INTERVAL_PRESETS, RANGE_PRESETS } from './presets';
import type { EarQuestionOption, GeneratedEarQuestion, NextQuestionSettings } from './types';

function pickRandom<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];
}

function resolveQuestionKeyId(settings: NextQuestionSettings, rng: () => number): string {
  if (settings.keyMode === 'C_major') return 'C_major';
  if (settings.keyMode === 'common_random') return pickRandom(COMMON_KEY_IDS, rng);
  return pickRandom(Object.keys(KEY_SIGNATURE_SPECS), rng);
}

/**
 * 根据激活配置与弱项熟练度记录生成一道标准练耳题（纯函数，完全可测）
 */
export function generateEarQuestion(
  questionIndex: number,
  settings: NextQuestionSettings,
  statsMap: Readonly<Record<string, KnowledgeItemStat>>,
  lastItemId: string | null,
  rng: () => number = Math.random
): GeneratedEarQuestion {
  const keyId = resolveQuestionKeyId(settings, rng);
  const range = RANGE_PRESETS[settings.rangePreset];

  // ==================== 1. 单音听辨模式 ====================
  if (settings.mode === 'single-note') {
    const scalePitchClasses = new Set(getScaleNotes(keyId, 4).map((n) => ((n.midi % 12) + 12) % 12));
    const candidatePcs =
      settings.difficulty === 'beginner'
        ? [...scalePitchClasses].sort((a, b) => a - b)
        : Array.from({ length: 12 }, (_, pc) => pc);

    const poolIds = candidatePcs.map((pc) => `note-pc:${pc}`);
    const chosenItemId = selectAdaptiveItem(poolIds, statsMap, {
      mode: settings.selectionStrategy,
      lastItemId,
      rng,
    });
    const targetPc = Number(chosenItemId.replace('note-pc:', ''));

    // 在音域内找出所有属于该音级的物理 MIDI 键并随机抽取一个八度位置
    const matchingMidis: number[] = [];
    for (let m = range.minMidi; m <= range.maxMidi; m++) {
      if (((m % 12) + 12) % 12 === targetPc) matchingMidis.push(m);
    }
    const chosenMidi =
      matchingMidis.length > 0 ? pickRandom(matchingMidis, rng) : 60 + targetPc;
    const targetNote = midiToSpelledNoteInKey(chosenMidi, keyId);
    const baseOctave = targetNote.octave;

    const options: EarQuestionOption[] = candidatePcs.map((pc) => {
      const sampleMidi = (baseOctave + 1) * 12 + pc;
      const spelled = midiToSpelledNoteInKey(sampleMidi, keyId);
      const pcName = formatPitchClass(spelled, true);
      const solfege = getSolfegeLabel(sampleMidi, keyId);
      return {
        id: String(pc),
        label: pcName,
        subLabel: `唱名 ${solfege}`,
        previewNotes: [spelled],
      };
    });

    return {
      questionIndex,
      mode: 'single-note',
      keyId,
      knowledgeItemId: chosenItemId,
      rootNote: targetNote,
      targetNotes: [targetNote],
      correctOptionId: String(targetPc),
      correctLabelZh: `${formatSpelledNote(targetNote, true)} (首调 ${getSolfegeLabel(chosenMidi, keyId)})`,
      options,
    };
  }

  // ==================== 2. 音程听辨模式 ====================
  if (settings.mode === 'interval') {
    const activeIntervals =
      settings.difficulty === 'custom' && settings.customIntervals.length > 0
        ? settings.customIntervals
        : [...INTERVAL_PRESETS[settings.difficulty === 'custom' ? 'beginner' : settings.difficulty]];

    const poolIds = activeIntervals.map((id) => `interval:${id}`);
    const chosenItemId = selectAdaptiveItem(poolIds, statsMap, {
      mode: settings.selectionStrategy,
      lastItemId,
      rng,
    });
    const intervalId = chosenItemId.replace('interval:', '');
    const spec = INTERVAL_SPECS[intervalId] ?? INTERVAL_SPECS.M3;

    const direction: 'up' | 'down' =
      settings.allowDescending && rng() < 0.45 ? 'down' : 'up';

    const minRoot = direction === 'down' ? range.minMidi + spec.semitones : range.minMidi;
    const maxRoot = direction === 'up' ? range.maxMidi - spec.semitones : range.maxMidi;
    const safeMin = Math.min(minRoot, maxRoot);
    const safeMax = Math.max(minRoot, maxRoot);
    const rootMidi = safeMin + Math.floor(rng() * (safeMax - safeMin + 1));

    const rootNote = midiToSpelledNoteInKey(rootMidi, keyId);
    const secondNote = transposeByInterval(rootNote, intervalId, direction);
    const targetNotes: SpelledNote[] =
      intervalId === 'P1' ? [rootNote, secondNote] : [rootNote, secondNote];

    const options: EarQuestionOption[] = activeIntervals.map((id) => {
      const s = INTERVAL_SPECS[id];
      const previewSecond = transposeByInterval(rootNote, id, direction);
      return {
        id,
        label: s.nameZh,
        subLabel: `${s.semitones} 半音`,
        previewNotes: [rootNote, previewSecond],
      };
    });

    const dirText = direction === 'down' ? '下行' : '上行';
    return {
      questionIndex,
      mode: 'interval',
      keyId,
      knowledgeItemId: chosenItemId,
      rootNote,
      targetNotes,
      correctOptionId: intervalId,
      correctLabelZh: `${spec.nameZh} · ${dirText} (${formatSpelledNote(rootNote, true)} → ${formatSpelledNote(secondNote, true)})`,
      options,
    };
  }

  // ==================== 3. 和弦听辨模式 ====================
  const activeChords =
    settings.difficulty === 'custom' && settings.customChords.length > 0
      ? settings.customChords
      : [...CHORD_PRESETS[settings.difficulty === 'custom' ? 'beginner' : settings.difficulty]];

  const poolIds = activeChords.map((id) => `chord:${id}`);
  const chosenItemId = selectAdaptiveItem(poolIds, statsMap, {
    mode: settings.selectionStrategy,
    lastItemId,
    rng,
  });
  const qualityId = chosenItemId.replace('chord:', '');
  const chordSpec = CHORD_QUALITY_SPECS[qualityId] ?? CHORD_QUALITY_SPECS.maj;

  const maxRoot = Math.max(range.minMidi, range.maxMidi - 14);
  const rootMidi = range.minMidi + Math.floor(rng() * (maxRoot - range.minMidi + 1));
  const rootNote = midiToSpelledNoteInKey(rootMidi, keyId);

  const inversion =
    settings.allowInversions && chordSpec.intervals.length > 1
      ? Math.floor(rng() * chordSpec.intervals.length)
      : 0;
  const targetNotes = buildChord(rootNote, qualityId, inversion);

  const options: EarQuestionOption[] = activeChords.map((id) => {
    const cs = CHORD_QUALITY_SPECS[id];
    return {
      id,
      label: cs.nameZh,
      subLabel: `${formatPitchClass(rootNote, true)}${cs.symbol}`,
      previewNotes: buildChord(rootNote, id, 0),
    };
  });

  const invSuffix = inversion > 0 ? ` (第 ${inversion} 转位)` : '';
  return {
    questionIndex,
    mode: 'chord',
    keyId,
    knowledgeItemId: chosenItemId,
    rootNote,
    targetNotes,
    correctOptionId: qualityId,
    correctLabelZh: `${formatPitchClass(rootNote, true)}${chordSpec.symbol} ${chordSpec.nameZh}${invSuffix} [${targetNotes.map((n) => formatSpelledNote(n, true)).join(' - ')}]`,
    options,
  };
}
