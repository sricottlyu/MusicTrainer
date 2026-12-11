import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCadenceProgression,
  CHORD_QUALITY_SPECS,
  CORE_INTERVAL_IDS,
  createSpelledNote,
  formatSpelledNote,
  INTERVAL_SPECS,
  KEY_SIGNATURE_SPECS,
  midiToSpelledNoteInKey,
} from '../../core/music-theory';
import type { PluginContext } from '../../core/plugin-system';
import {
  CompactSelect,
  GuitarFretboardWindow,
  OptionGrid,
  PianoRollWindow,
  SegmentedPills,
  StaffWidget,
  ToggleChip,
  type OptionButtonItem,
  type StaffClefMode,
  type StaffNoteItem,
  type WidgetHighlightStatus,
} from '../../core/widgets';
import {
  areNextSettingsEqual,
  DEFAULT_IMMEDIATE_SETTINGS,
  DEFAULT_NEXT_SETTINGS,
} from './presets';
import { generateEarQuestion } from './question-generator';
import type {
  AnswerViewMode,
  DifficultyTier,
  EarTrainingMode,
  GeneratedEarQuestion,
  ImmediateViewSettings,
  KeySelectionMode,
  NextQuestionSettings,
  RangePresetId,
  ReferencePlayMode,
} from './types';

const PLUGIN_ID = 'ear-trainer';
const HOTKEY_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

export interface EarTrainerPluginProps {
  context: PluginContext;
}

interface FeedbackState {
  isCorrect: boolean;
  selectedOptionId?: string;
  userMidis: number[];
}

/**
 * V1 首发综合练耳插件：串联乐理内核、真实采样音色、MIDI/键盘总线、五线谱、滑动钢琴窗、滑动吉他指板与弱项自适应
 */
export const EarTrainerPlugin: React.FC<EarTrainerPluginProps> = ({ context }) => {
  const [activeSettings, setActiveSettings] = useState<NextQuestionSettings>(DEFAULT_NEXT_SETTINGS);
  const [pendingSettings, setPendingSettings] = useState<NextQuestionSettings>(DEFAULT_NEXT_SETTINGS);
  const [immediate, setImmediate] = useState<ImmediateViewSettings>(DEFAULT_IMMEDIATE_SETTINGS);
  const [showCustomDrawer, setShowCustomDrawer] = useState(false);

  const [question, setQuestion] = useState<GeneratedEarQuestion>(() =>
    generateEarQuestion(1, DEFAULT_NEXT_SETTINGS, context.stats.getItemStatsMap(PLUGIN_ID), null)
  );
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [selectedMidis, setSelectedMidis] = useState<number[]>([]);
  const [activeHeldMidis, setActiveHeldMidis] = useState<Set<number>>(() => new Set());

  // 同步引用：解决真实 MIDI 键盘同时拍下三和弦时数毫秒内连续事件跨越 React 批处理的丢音问题 (Review Focus #2)
  const phaseRef = useRef<'answering' | 'feedback'>('answering');
  const selectedMidisRef = useRef<number[]>([]);
  const questionRef = useRef<GeneratedEarQuestion>(question);
  const immediateRef = useRef<ImmediateViewSettings>(immediate);
  const pendingSettingsRef = useRef<NextQuestionSettings>(pendingSettings);
  const lastItemIdRef = useRef<string | null>(question.knowledgeItemId);
  const activeVoicesByMidiRef = useRef<Map<number, string>>(new Map());
  const autoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  questionRef.current = question;
  immediateRef.current = immediate;
  pendingSettingsRef.current = pendingSettings;

  // 初始化恢复本地持久化的练习配置与历史弱项记录
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await context.stats.hydratePlugin(PLUGIN_ID);
      const savedNext = await context.storage.readJson<Partial<NextQuestionSettings>>(
        PLUGIN_ID,
        'nextSettings'
      );
      const savedImm = await context.storage.readJson<Partial<ImmediateViewSettings>>(
        PLUGIN_ID,
        'immediateSettings'
      );
      if (cancelled) return;
      if (savedImm) {
        const mergedImm = { ...DEFAULT_IMMEDIATE_SETTINGS, ...savedImm };
        immediateRef.current = mergedImm;
        setImmediate(mergedImm);
      }
      if (savedNext) {
        const merged = { ...DEFAULT_NEXT_SETTINGS, ...savedNext };
        pendingSettingsRef.current = merged;
        setPendingSettings(merged);

        // 冷启动且用户尚未作答第 1 题时，直接将持久化配置应用为第 1 题，不残留“下一题生效”横幅
        if (
          questionRef.current.questionIndex === 1 &&
          phaseRef.current === 'answering' &&
          selectedMidisRef.current.length === 0 &&
          !areNextSettingsEqual(merged, DEFAULT_NEXT_SETTINGS)
        ) {
          setActiveSettings(merged);
          const hydratedQ = generateEarQuestion(
            1,
            merged,
            context.stats.getItemStatsMap(PLUGIN_ID),
            null
          );
          lastItemIdRef.current = hydratedQ.knowledgeItemId;
          questionRef.current = hydratedQ;
          setQuestion(hydratedQ);
          playQuestionAudio(hydratedQ, immediateRef.current.playMode);
        }
      }
    })();
    return () => {
      cancelled = true;
      if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current);
      context.audio.stopAll();
    };
  }, [context.stats, context.storage, context.audio]);

  const updateNextSettings = (patch: Partial<NextQuestionSettings>) => {
    setPendingSettings((prev) => {
      const next = { ...prev, ...patch };
      void context.storage.writeJson(PLUGIN_ID, 'nextSettings', next);
      return next;
    });
  };

  const updateImmediate = (patch: Partial<ImmediateViewSettings>) => {
    setImmediate((prev) => {
      const next = { ...prev, ...patch };
      void context.storage.writeJson(PLUGIN_ID, 'immediateSettings', next);
      return next;
    });
  };

  const playQuestionAudio = useCallback(
    (q: GeneratedEarQuestion, playMode = immediateRef.current.playMode) => {
      context.audio.stopAll();
      const midis = q.targetNotes.map((n) => n.midi);
      if (q.mode === 'single-note') {
        context.audio.playNote(midis[0], { durationSec: 1.1 });
      } else {
        void context.audio.playChord(midis, playMode);
      }
    },
    [context.audio]
  );

  const playReferenceAudio = useCallback(
    (q: GeneratedEarQuestion, refMode: ReferencePlayMode) => {
      if (refMode === 'none') return;
      context.audio.stopAll();
      if (refMode === 'a4') {
        context.audio.playNote(69, { durationSec: 1.0 });
        return;
      }
      const keySpec = KEY_SIGNATURE_SPECS[q.keyId] ?? KEY_SIGNATURE_SPECS.C_major;
      if (refMode === 'tonic-note') {
        const tonic = createSpelledNote(keySpec.tonic, keySpec.tonicAlter, 4);
        context.audio.playNote(tonic.midi, { durationSec: 1.0 });
        return;
      }
      const cadence = buildCadenceProgression(q.keyId, 4).map((chord) =>
        chord.map((n) => n.midi)
      );
      void context.audio.playCadence(cadence, 0.42);
    },
    [context.audio]
  );

  // 首次挂载自动发声播放第 1 题
  useEffect(() => {
    playQuestionAudio(questionRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const advanceToNextQuestion = useCallback(() => {
    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    context.audio.stopAll();

    const appliedSettings = pendingSettingsRef.current;
    setActiveSettings(appliedSettings);

    const nextQ = generateEarQuestion(
      questionRef.current.questionIndex + 1,
      appliedSettings,
      context.stats.getItemStatsMap(PLUGIN_ID),
      lastItemIdRef.current
    );
    lastItemIdRef.current = nextQ.knowledgeItemId;
    questionRef.current = nextQ;

    phaseRef.current = 'answering';
    selectedMidisRef.current = [];
    setSelectedMidis([]);
    setFeedback(null);
    setQuestion(nextQ);
    playQuestionAudio(nextQ);
  }, [context.audio, context.stats, playQuestionAudio]);

  const finalizeGrading = useCallback(
    (isCorrect: boolean, userMidis: number[], selectedOptionId?: string) => {
      if (phaseRef.current !== 'answering') return;
      phaseRef.current = 'feedback';

      const q = questionRef.current;
      setFeedback({ isCorrect, userMidis, selectedOptionId });
      void context.stats.recordAttempt(PLUGIN_ID, q.knowledgeItemId, isCorrect);

      if (isCorrect && immediateRef.current.autoAdvanceOnCorrect) {
        autoNextTimerRef.current = setTimeout(() => {
          advanceToNextQuestion();
        }, 800);
      }
    },
    [advanceToNextQuestion, context.stats]
  );

  const handleOptionSelect = useCallback(
    (optionId: string) => {
      if (phaseRef.current !== 'answering') return;
      const q = questionRef.current;
      const opt = q.options.find((o) => o.id === optionId);
      if (!opt) return;
      const isCorrect = optionId === q.correctOptionId;
      const userMidis = opt.previewNotes.map((n) => n.midi);
      finalizeGrading(isCorrect, userMidis, optionId);
    },
    [finalizeGrading]
  );

  /**
   * 处理来自钢琴窗、吉他指板、外接 MIDI 真琴或虚拟键盘琴键的音符按下输入
   */
  const handleInstrumentNoteInput = useCallback(
    (midi: number, velocity = 0.85, allowToggleDeselect = false) => {
      // 无论作答态还是答后自由试弹对比态，按下即实时发声
      const voiceId = context.audio.playNote(midi, { velocity });
      const prevVoice = activeVoicesByMidiRef.current.get(midi);
      if (prevVoice) context.audio.stopNote(prevVoice);
      activeVoicesByMidiRef.current.set(midi, voiceId);

      setActiveHeldMidis((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });

      // 若已判分（自由试弹对比态），仅发声试弹，绝不重复计分！
      if (phaseRef.current !== 'answering') {
        return;
      }

      const q = questionRef.current;
      const imm = immediateRef.current;
      const isHintingRoot = q.mode !== 'single-note' && imm.hintRootOnInstrument;
      const rootMidi = q.rootNote.midi;

      // Review Focus #3：开启“提示根音”时，若用户按习惯连同根音一起弹下，智能吸收根音而不占用剩余槽位
      if (isHintingRoot) {
        const isSameAsRoot =
          q.mode === 'chord'
            ? ((midi % 12) + 12) % 12 === ((rootMidi % 12) + 12) % 12
            : midi === rootMidi && q.correctOptionId !== 'P1';
        if (isSameAsRoot) {
          return;
        }
      }

      const currentList = selectedMidisRef.current;
      const existingIdx = currentList.indexOf(midi);
      if (existingIdx !== -1) {
        if (allowToggleDeselect) {
          const removed = currentList.filter((m) => m !== midi);
          selectedMidisRef.current = removed;
          setSelectedMidis(removed);
        }
        return;
      }

      const nextList = [...currentList, midi];
      selectedMidisRef.current = nextList;
      setSelectedMidis(nextList);

      const requiredRemaining =
        q.mode === 'single-note'
          ? 1
          : isHintingRoot
            ? Math.max(1, q.targetNotes.length - 1)
            : q.targetNotes.length;

      if (nextList.length >= requiredRemaining) {
        const submitted = isHintingRoot ? [rootMidi, ...nextList] : [...nextList];
        const targetMidis = q.targetNotes.map((n) => n.midi);

        let isCorrect = false;
        if (q.mode === 'single-note') {
          isCorrect = submitted[0] === targetMidis[0];
        } else if (q.mode === 'interval') {
          const subSorted = [...submitted].sort((a, b) => a - b);
          const tgtSorted = [...targetMidis].sort((a, b) => a - b);
          isCorrect =
            subSorted.length === tgtSorted.length &&
            subSorted.every((val, idx) => val === tgtSorted[idx]);
        } else {
          // 和弦模式按音级集合 (Pitch Class Set) 匹配，兼容不同把位与手型排列
          const subPcs = new Set(submitted.map((m) => ((m % 12) + 12) % 12));
          const tgtPcs = new Set(targetMidis.map((m) => ((m % 12) + 12) % 12));
          isCorrect =
            subPcs.size === tgtPcs.size && [...tgtPcs].every((pc) => subPcs.has(pc));
        }

        finalizeGrading(isCorrect, submitted);
      }
    },
    [context.audio, finalizeGrading]
  );

  const handleInstrumentNoteRelease = useCallback(
    (midi: number) => {
      const voiceId = activeVoicesByMidiRef.current.get(midi);
      if (voiceId) {
        context.audio.stopNote(voiceId);
        activeVoicesByMidiRef.current.delete(midi);
      }
      setActiveHeldMidis((prev) => {
        if (!prev.has(midi)) return prev;
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
    },
    [context.audio]
  );

  // 订阅底座统一输入总线（MIDI 电钢琴 + 电脑键盘快捷键/虚拟琴键）
  useEffect(() => {
    void context.input.init();

    const offNoteOn = context.input.onNoteOn((ev) => {
      handleInstrumentNoteInput(ev.midi, ev.velocity, false);
    });
    const offNoteOff = context.input.onNoteOff((ev) => {
      handleInstrumentNoteRelease(ev.midi);
    });
    const offShortcut = context.input.onShortcut((action) => {
      if (action.type === 'replay') {
        playQuestionAudio(questionRef.current);
      } else if (action.type === 'reference') {
        playReferenceAudio(questionRef.current, activeSettings.referenceMode);
      } else if (action.type === 'next') {
        advanceToNextQuestion();
      } else if (action.type === 'option') {
        const opt = questionRef.current.options[action.index];
        if (opt && immediateRef.current.answerView === 'buttons') {
          handleOptionSelect(opt.id);
        }
      }
    });

    return () => {
      offNoteOn();
      offNoteOff();
      offShortcut();
    };
  }, [
    context.input,
    activeSettings.referenceMode,
    advanceToNextQuestion,
    handleInstrumentNoteInput,
    handleInstrumentNoteRelease,
    handleOptionSelect,
    playQuestionAudio,
    playReferenceAudio,
  ]);

  const hasPendingChanges = !areNextSettingsEqual(activeSettings, pendingSettings);

  // 计算五线谱当前使用的谱号：auto 下电吉他音色用 treble_8vb，钢琴用 grand 大谱表
  const effectiveClef: StaffClefMode = useMemo(() => {
    if (immediate.staffClefPolicy !== 'auto') return immediate.staffClefPolicy;
    const isGuitar = String(context.activeInstrument).startsWith('electric-');
    return isGuitar ? 'treble_8vb' : 'grand';
  }, [immediate.staffClefPolicy, context.activeInstrument]);

  // 计算钢琴窗、指板与五线谱的统一语义高亮映射
  const { midiHighlights, staffNotes } = useMemo(() => {
    const map: Record<number, WidgetHighlightStatus> = {};
    const sNotes: StaffNoteItem[] = [];
    const isHintingRoot =
      question.mode !== 'single-note' && immediate.hintRootOnInstrument;

    if (!feedback) {
      if (isHintingRoot) {
        map[question.rootNote.midi] = 'reference';
        sNotes.push({ note: question.rootNote, status: 'reference' });
      }
      for (const m of selectedMidis) {
        map[m] = 'selected';
        sNotes.push({ note: midiToSpelledNoteInKey(m, question.keyId), status: 'selected' });
      }
    } else {
      const targetMidiSet = new Set(question.targetNotes.map((n) => n.midi));
      for (const m of feedback.userMidis) {
        if (!targetMidiSet.has(m)) {
          map[m] = 'wrong';
          sNotes.push({ note: midiToSpelledNoteInKey(m, question.keyId), status: 'wrong' });
        }
      }
      for (const n of question.targetNotes) {
        map[n.midi] = 'correct';
        sNotes.push({ note: n, status: 'correct' });
      }
    }

    return { midiHighlights: map, staffNotes: sNotes };
  }, [question, immediate.hintRootOnInstrument, feedback, selectedMidis]);

  const optionButtonItems: OptionButtonItem[] = useMemo(() => {
    return question.options.map((opt, idx) => {
      let status: WidgetHighlightStatus = 'default';
      if (feedback) {
        if (opt.id === question.correctOptionId) {
          status = 'correct';
        } else if (feedback.selectedOptionId === opt.id) {
          status = 'wrong';
        }
      }
      return {
        id: opt.id,
        label: opt.label,
        subLabel: opt.subLabel,
        hotkey: HOTKEY_LABELS[idx],
        status,
      };
    });
  }, [question, feedback]);

  const toggleCustomItem = (kind: 'interval' | 'chord', itemId: string) => {
    const current =
      kind === 'interval' ? pendingSettings.customIntervals : pendingSettings.customChords;
    const exists = current.includes(itemId);
    // 至少保留 1 个勾选项
    const nextList = exists
      ? current.length > 1
        ? current.filter((x) => x !== itemId)
        : current
      : [...current, itemId];

    if (kind === 'interval') {
      updateNextSettings({ difficulty: 'custom', customIntervals: nextList });
    } else {
      updateNextSettings({ difficulty: 'custom', customChords: nextList });
    }
  };

  const requiredRemainingCount =
    question.mode === 'single-note'
      ? 1
      : immediate.hintRootOnInstrument
        ? Math.max(1, question.targetNotes.length - 1)
        : question.targetNotes.length;

  return (
    <div
      className="et-stage"
      data-testid="ear-trainer-stage"
      data-target-midis={question.targetNotes.map((n) => n.midi).join(',')}
      data-correct-option-id={question.correctOptionId}
    >
      {/* 第一层：结构化两行常驻工具栏（左对齐主选 + 紧凑下拉 + 右对齐状态开关芯片，彻底消除折行空白） */}
      <section className="et-settings-bar">
        <div className="et-settings-row">
          <span className="et-row-tag">出题</span>
          <div className="et-row-controls">
            <SegmentedPills<EarTrainingMode>
              label="题型"
              variant="primary"
              testIdPrefix="mode-pill"
              value={pendingSettings.mode}
              pendingBadge={pendingSettings.mode !== activeSettings.mode}
              options={[
                { value: 'single-note', label: '单音' },
                { value: 'interval', label: '音程' },
                { value: 'chord', label: '和弦' },
              ]}
              onChange={(mode) => updateNextSettings({ mode })}
            />

            <SegmentedPills<DifficultyTier>
              label="难度"
              variant="subtle"
              testIdPrefix="diff-pill"
              value={pendingSettings.difficulty}
              pendingBadge={pendingSettings.difficulty !== activeSettings.difficulty}
              options={[
                { value: 'beginner', label: '入门' },
                { value: 'intermediate', label: '进阶' },
                { value: 'all', label: '全部' },
                ...(pendingSettings.mode !== 'single-note'
                  ? [{ value: 'custom' as const, label: '自选 ▾' }]
                  : []),
              ]}
              onChange={(difficulty) => {
                updateNextSettings({ difficulty });
                setShowCustomDrawer(difficulty === 'custom');
              }}
            />

            <CompactSelect<KeySelectionMode>
              label="调性"
              testId="key-select"
              value={pendingSettings.keyMode}
              pendingBadge={pendingSettings.keyMode !== activeSettings.keyMode}
              options={[
                { value: 'C_major', label: 'C 大调' },
                { value: 'common_random', label: '常用调随机' },
                { value: 'all_random', label: '15调全随机' },
              ]}
              onChange={(keyMode) => updateNextSettings({ keyMode })}
            />

            <CompactSelect<RangePresetId>
              label="音域"
              testId="range-select"
              value={pendingSettings.rangePreset}
              pendingBadge={pendingSettings.rangePreset !== activeSettings.rangePreset}
              options={[
                { value: 'piano_mid', label: 'C3~C5' },
                { value: 'guitar_std', label: 'E2~D5 (吉他)' },
              ]}
              onChange={(rangePreset) => updateNextSettings({ rangePreset })}
            />

            <CompactSelect<ReferencePlayMode>
              label="参考音"
              testId="ref-select"
              value={pendingSettings.referenceMode}
              pendingBadge={pendingSettings.referenceMode !== activeSettings.referenceMode}
              options={[
                { value: 'cadence', label: 'I-IV-V-I 走向' },
                { value: 'tonic-note', label: '主音' },
                { value: 'a4', label: '标准音 A4' },
                { value: 'none', label: '关闭' },
              ]}
              onChange={(referenceMode) => updateNextSettings({ referenceMode })}
            />
          </div>

          <div className="et-row-right">
            <ToggleChip
              label="弱项自适应"
              testId="adaptive-chip"
              checked={pendingSettings.selectionStrategy === 'adaptive'}
              pendingBadge={pendingSettings.selectionStrategy !== activeSettings.selectionStrategy}
              onChange={(checked) =>
                updateNextSettings({ selectionStrategy: checked ? 'adaptive' : 'uniform' })
              }
            />

            {pendingSettings.mode === 'interval' && (
              <ToggleChip
                label="含下行音程"
                testId="descending-chip"
                checked={pendingSettings.allowDescending}
                pendingBadge={pendingSettings.allowDescending !== activeSettings.allowDescending}
                onChange={(allowDescending) => updateNextSettings({ allowDescending })}
              />
            )}

            {pendingSettings.mode === 'chord' && (
              <ToggleChip
                label="含和弦转位"
                testId="inversion-chip"
                checked={pendingSettings.allowInversions}
                pendingBadge={pendingSettings.allowInversions !== activeSettings.allowInversions}
                onChange={(allowInversions) => updateNextSettings({ allowInversions })}
              />
            )}
          </div>
        </div>

        <div className="et-settings-row">
          <span className="et-row-tag">交互</span>
          <div className="et-row-controls">
            <SegmentedPills<AnswerViewMode>
              label="作答"
              variant="primary"
              testIdPrefix="view-pill"
              value={immediate.answerView}
              options={[
                { value: 'buttons', label: '选项按钮' },
                { value: 'piano', label: '钢琴窗 (+MIDI)' },
                { value: 'fretboard', label: '吉他指板' },
              ]}
              onChange={(answerView) => updateImmediate({ answerView })}
            />

            {question.mode !== 'single-note' && (
              <SegmentedPills<'arpeggio-then-block' | 'arpeggio-up' | 'block'>
                label="播法"
                variant="subtle"
                testIdPrefix="playmode-pill"
                value={
                  immediate.playMode === 'arpeggio-down'
                    ? 'arpeggio-up'
                    : immediate.playMode
                }
                options={[
                  { value: 'arpeggio-then-block', label: '分解+齐奏' },
                  { value: 'arpeggio-up', label: '仅分解' },
                  { value: 'block', label: '仅齐奏' },
                ]}
                onChange={(playMode) => {
                  updateImmediate({ playMode });
                  playQuestionAudio(question, playMode);
                }}
              />
            )}

            <CompactSelect<'note-name' | 'solfege' | 'hidden'>
              label="键/品标注"
              testId="label-select"
              value={immediate.labelMode}
              options={[
                { value: 'note-name', label: '音名' },
                { value: 'solfege', label: '首调唱名' },
                { value: 'hidden', label: '盲弹隐藏' },
              ]}
              onChange={(labelMode) => updateImmediate({ labelMode })}
            />
          </div>

          <div className="et-row-right">
            {immediate.answerView !== 'buttons' && question.mode !== 'single-note' && (
              <ToggleChip
                label="提示根音"
                testId="hint-root-chip"
                checked={immediate.hintRootOnInstrument}
                onChange={(hintRootOnInstrument) => {
                  selectedMidisRef.current = [];
                  setSelectedMidis([]);
                  updateImmediate({ hintRootOnInstrument });
                }}
              />
            )}

            <ToggleChip
              label="五线谱联觉"
              testId="staff-toggle-chip"
              checked={immediate.showStaff}
              onChange={(showStaff) => updateImmediate({ showStaff })}
            />

            {immediate.answerView === 'fretboard' && (
              <ToggleChip
                label="显示品数"
                testId="fretnum-chip"
                checked={immediate.showFretNumbers}
                onChange={(showFretNumbers) => updateImmediate({ showFretNumbers })}
              />
            )}

            <ToggleChip
              label="答对自动下一题"
              testId="auto-next-chip"
              checked={immediate.autoAdvanceOnCorrect}
              onChange={(autoAdvanceOnCorrect) => updateImmediate({ autoAdvanceOnCorrect })}
            />
          </div>
        </div>

        {/* 自选题库展开抽屉（无阻塞内联芯片） */}
        {showCustomDrawer && pendingSettings.mode !== 'single-note' && (
          <div className="et-custom-drawer">
            {pendingSettings.mode === 'interval'
              ? CORE_INTERVAL_IDS.map((id) => {
                  const checked = pendingSettings.customIntervals.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`et-chip ${checked ? 'is-checked' : ''}`}
                      onClick={() => toggleCustomItem('interval', id)}
                    >
                      {INTERVAL_SPECS[id].nameZh}
                    </button>
                  );
                })
              : Object.values(CHORD_QUALITY_SPECS).map((cs) => {
                  const checked = pendingSettings.customChords.includes(cs.id);
                  return (
                    <button
                      key={cs.id}
                      type="button"
                      className={`et-chip ${checked ? 'is-checked' : ''}`}
                      onClick={() => toggleCustomItem('chord', cs.id)}
                    >
                      {cs.nameZh}
                    </button>
                  );
                })}
          </div>
        )}

        {hasPendingChanges && (
          <div className="et-pending-banner" data-testid="pending-settings-banner">
            <span>新出题参数已保存，将在进入下一题时无缝生效</span>
            <button
              type="button"
              className="et-apply-now-link"
              onClick={advanceToNextQuestion}
            >
              立即换新题
            </button>
          </div>
        )}
      </section>

      {/* 第二层：题目播放控制卡片 + 可选五线谱联觉面板 */}
      <section className={`et-middle-deck ${immediate.showStaff ? 'with-staff' : 'no-staff'}`}>
        <div className="et-prompt-card">
          <div className="et-prompt-header">
            <span className="et-q-badge" data-testid="question-counter">
              第 {question.questionIndex} 题
            </span>
            <span className="et-key-tag">
              当前调性：{KEY_SIGNATURE_SPECS[question.keyId]?.nameZh ?? question.keyId}
            </span>
          </div>

          <div className="et-play-actions">
            <button
              type="button"
              className="et-primary-btn"
              onClick={() => playQuestionAudio(question)}
            >
              ▶ 重播题目 <kbd>Space</kbd>
            </button>
            {activeSettings.referenceMode !== 'none' && (
              <button
                type="button"
                className="et-secondary-btn"
                onClick={() => playReferenceAudio(question, activeSettings.referenceMode)}
              >
                ♫ 听参考音 <kbd>R</kbd>
              </button>
            )}
            <button
              type="button"
              data-testid="next-question-btn"
              className="et-ghost-btn"
              onClick={advanceToNextQuestion}
            >
              下一题 → <kbd>Enter</kbd>
            </button>
          </div>

          {!feedback && immediate.answerView !== 'buttons' && (
            <div className="et-instrument-progress">
              <span>
                请在{immediate.answerView === 'piano' ? '钢琴窗（或外接 MIDI 真琴）' : '吉他指板'}上按出听到的音
                {question.mode !== 'single-note' && immediate.hintRootOnInstrument
                  ? `（蓝色基准根音 ${formatSpelledNote(question.rootNote, true)} 已标出，还需选 ${
                      requiredRemainingCount - selectedMidis.length
                    } 个音）`
                  : `（已选 ${selectedMidis.length} / ${requiredRemainingCount} 个音）`}
              </span>
              {selectedMidis.length > 0 && (
                <button
                  type="button"
                  className="et-clear-link"
                  onClick={() => {
                    selectedMidisRef.current = [];
                    setSelectedMidis([]);
                  }}
                >
                  清空重选
                </button>
              )}
            </div>
          )}

          {feedback && (
            <div
              data-testid="feedback-banner"
              className={`et-feedback-box ${feedback.isCorrect ? 'is-correct' : 'is-wrong'}`}
            >
              <div className="et-feedback-title">
                {feedback.isCorrect ? '✓ 回答正确！' : '✗ 回答错误 — 试试自由弹奏或 AB 对比听听差别'}
              </div>
              <div className="et-feedback-detail">正确答案：{question.correctLabelZh}</div>
              <div className="et-ab-actions">
                <button
                  type="button"
                  data-testid="ab-play-mine-btn"
                  className="et-ab-btn"
                  onClick={() => {
                    context.audio.stopAll();
                    if (feedback.userMidis.length === 1) {
                      context.audio.playNote(feedback.userMidis[0], { durationSec: 1.0 });
                    } else {
                      void context.audio.playChord(feedback.userMidis, immediate.playMode);
                    }
                  }}
                >
                  🔊 听我的答案
                </button>
                <button
                  type="button"
                  data-testid="ab-play-correct-btn"
                  className="et-ab-btn is-green"
                  onClick={() => playQuestionAudio(question)}
                >
                  🎯 听正确答案
                </button>
              </div>
            </div>
          )}
        </div>

        {immediate.showStaff && (
          <div className="et-staff-panel">
            <div className="et-staff-toolbar">
              <span>
                五线谱联觉（
                {effectiveClef === 'treble_8vb'
                  ? '吉他 8vb 高音谱表'
                  : effectiveClef === 'grand'
                    ? '钢琴大谱表'
                    : effectiveClef === 'bass'
                      ? '低音谱表'
                      : '高音谱表'}
                ）
              </span>
              <select
                aria-label="五线谱谱号策略"
                data-testid="staff-clef-select"
                className="et-clef-select"
                value={immediate.staffClefPolicy}
                onChange={(e) =>
                  updateImmediate({
                    staffClefPolicy: e.target.value as ImmediateViewSettings['staffClefPolicy'],
                  })
                }
              >
                <option value="auto">谱号: 随乐器自动</option>
                <option value="grand">大谱表 (Grand)</option>
                <option value="treble_8vb">吉他高音 8vb</option>
                <option value="treble">标准高音谱表</option>
                <option value="bass">标准低音谱表</option>
              </select>
            </div>
            <StaffWidget
              clef={effectiveClef}
              keyId={question.keyId}
              notes={staffNotes}
              renderAsChord
            />
          </div>
        )}
      </section>

      {/* 第三层：完全解耦的自由作答交互组件区 */}
      <section className="et-answer-deck">
        {immediate.answerView === 'buttons' && (
          <OptionGrid
            options={optionButtonItems}
            disabled={feedback !== null}
            onSelect={handleOptionSelect}
          />
        )}

        {immediate.answerView === 'piano' && (
          <PianoRollWindow
            keyId={question.keyId}
            labelMode={immediate.labelMode}
            highlights={midiHighlights}
            activeMidis={activeHeldMidis}
            onNoteDown={(midi) => handleInstrumentNoteInput(midi, 0.85, true)}
            onNoteUp={(midi) => handleInstrumentNoteRelease(midi)}
          />
        )}

        {immediate.answerView === 'fretboard' && (
          <GuitarFretboardWindow
            keyId={question.keyId}
            showFretNumbers={immediate.showFretNumbers}
            labelMode={immediate.labelMode}
            midiHighlights={midiHighlights}
            activeMidis={activeHeldMidis}
            onFretDown={({ midi }) => handleInstrumentNoteInput(midi, 0.85, true)}
            onFretUp={({ midi }) => handleInstrumentNoteRelease(midi)}
          />
        )}
      </section>
    </div>
  );
};
