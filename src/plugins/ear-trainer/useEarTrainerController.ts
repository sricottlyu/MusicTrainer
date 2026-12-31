import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCadenceProgression,
  createSpelledNote,
  KEY_SIGNATURE_SPECS,
} from '../../core/music-theory';
import type { PluginContext } from '../../core/plugin-system';
import {
  useInstrumentVoiceBridge,
  useStreamingSettings,
} from '../../core/practice-session';
import type { OptionButtonItem, WidgetHighlightStatus } from '../../core/widgets';
import {
  absorbAndCollectNote,
  deriveEarVisualState,
  getRequiredNoteCount,
  gradeInstrumentSubmission,
  gradeOptionSubmission,
  resolveEffectiveClef,
  type EarFeedbackState,
} from './grading';
import {
  areNextSettingsEqual,
  DEFAULT_IMMEDIATE_SETTINGS,
  DEFAULT_NEXT_SETTINGS,
} from './presets';
import { generateEarQuestion } from './question-generator';
import type {
  GeneratedEarQuestion,
  ImmediateViewSettings,
  NextQuestionSettings,
  ReferencePlayMode,
} from './types';

export const EAR_TRAINER_PLUGIN_ID = 'ear-trainer';
const HOTKEY_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

/**
 * 综合练耳插件控制器 Hook
 * 复用底座 useStreamingSettings 与 useInstrumentVoiceBridge，集中管理播音、判分、MIDI/键盘订阅与震动反馈
 */
export function useEarTrainerController(context: PluginContext) {
  const [question, setQuestion] = useState<GeneratedEarQuestion>(() =>
    generateEarQuestion(
      1,
      DEFAULT_NEXT_SETTINGS,
      context.stats.getItemStatsMap(EAR_TRAINER_PLUGIN_ID),
      null
    )
  );
  const [feedback, setFeedback] = useState<EarFeedbackState | null>(null);
  const [selectedMidis, setSelectedMidis] = useState<number[]>([]);

  // 同步引用：避免真实 MIDI 键盘毫秒级并发和弦跨越 React 批处理丢音 (Review Focus #2)
  const phaseRef = useRef<'answering' | 'feedback'>('answering');
  const selectedMidisRef = useRef<number[]>([]);
  const questionRef = useRef<GeneratedEarQuestion>(question);
  const lastItemIdRef = useRef<string | null>(question.knowledgeItemId);
  const autoNextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  questionRef.current = question;

  const { activeHeldMidis, triggerNoteDown, triggerNoteUp } = useInstrumentVoiceBridge(
    context.audio
  );

  const playQuestionAudio = useCallback(
    (q: GeneratedEarQuestion, playMode: ImmediateViewSettings['playMode']) => {
      context.audio.stopAll();
      const midis = q.targetNotes.map((n) => n.midi);
      if (q.mode === 'single-note') {
        context.audio.playNote(midis[0], { durationSec: 1.1 });
      } else {
        // 下行音程严格按 [高音, 低音] 原序分解播音，彻底修复被强行升序播放的 Bug
        const preserveOrder = q.mode === 'interval' && q.direction === 'down';
        void context.audio.playChord(midis, playMode, { preserveOrder });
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

  const beforeHydrate = useCallback(
    () => context.stats.hydratePlugin(EAR_TRAINER_PLUGIN_ID),
    [context.stats]
  );

  const canApplyColdStartNext = useCallback(
    () =>
      questionRef.current.questionIndex === 1 &&
      phaseRef.current === 'answering' &&
      selectedMidisRef.current.length === 0,
    []
  );

  const onColdStartNextHydrated = useCallback(
    (mergedNext: NextQuestionSettings, hydratedImm: ImmediateViewSettings) => {
      const hydratedQ = generateEarQuestion(
        1,
        mergedNext,
        context.stats.getItemStatsMap(EAR_TRAINER_PLUGIN_ID),
        null
      );
      lastItemIdRef.current = hydratedQ.knowledgeItemId;
      questionRef.current = hydratedQ;
      setQuestion(hydratedQ);
      playQuestionAudio(hydratedQ, hydratedImm.playMode);
    },
    [context.stats, playQuestionAudio]
  );

  const settings = useStreamingSettings<NextQuestionSettings, ImmediateViewSettings>({
    pluginId: EAR_TRAINER_PLUGIN_ID,
    storage: context.storage,
    defaultNext: DEFAULT_NEXT_SETTINGS,
    defaultImmediate: DEFAULT_IMMEDIATE_SETTINGS,
    areNextEqual: areNextSettingsEqual,
    beforeHydrate,
    canApplyColdStartNext,
    onColdStartNextHydrated,
  });

  // 首次挂载自动播放第 1 题；卸载时清理自动推进定时器与音频
  useEffect(() => {
    playQuestionAudio(questionRef.current, settings.immediateRef.current.playMode);
    return () => {
      if (autoNextTimerRef.current) clearTimeout(autoNextTimerRef.current);
      context.audio.stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const replayCurrentQuestion = useCallback(
    (overridePlayMode?: ImmediateViewSettings['playMode']) => {
      playQuestionAudio(
        questionRef.current,
        overridePlayMode ?? settings.immediateRef.current.playMode
      );
    },
    [playQuestionAudio, settings.immediateRef]
  );

  const playMineComparison = useCallback(() => {
    if (!feedback) return;
    context.audio.stopAll();
    if (feedback.userMidis.length === 1) {
      context.audio.playNote(feedback.userMidis[0], { durationSec: 1.0 });
    } else {
      const preserveOrder =
        questionRef.current.mode === 'interval' && questionRef.current.direction === 'down';
      void context.audio.playChord(feedback.userMidis, settings.immediateRef.current.playMode, {
        preserveOrder,
      });
    }
  }, [context.audio, feedback, settings.immediateRef]);

  const advanceToNextQuestion = useCallback(() => {
    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    context.audio.stopAll();

    const appliedSettings = settings.commitPending();
    const nextQ = generateEarQuestion(
      questionRef.current.questionIndex + 1,
      appliedSettings,
      context.stats.getItemStatsMap(EAR_TRAINER_PLUGIN_ID),
      lastItemIdRef.current
    );
    lastItemIdRef.current = nextQ.knowledgeItemId;
    questionRef.current = nextQ;

    phaseRef.current = 'answering';
    selectedMidisRef.current = [];
    setSelectedMidis([]);
    setFeedback(null);
    setQuestion(nextQ);
    playQuestionAudio(nextQ, settings.immediateRef.current.playMode);
  }, [context.audio, context.stats, playQuestionAudio, settings]);

  const finalizeGrading = useCallback(
    (isCorrect: boolean, userMidis: number[], selectedOptionId?: string) => {
      if (phaseRef.current !== 'answering') return;
      phaseRef.current = 'feedback';

      const q = questionRef.current;
      setFeedback({ isCorrect, userMidis, selectedOptionId });
      context.triggerHaptic(isCorrect ? 'success' : 'error');
      void context.stats.recordAttempt(EAR_TRAINER_PLUGIN_ID, q.knowledgeItemId, isCorrect).catch(() => {});

      if (isCorrect && settings.immediateRef.current.autoAdvanceOnCorrect) {
        autoNextTimerRef.current = setTimeout(() => {
          advanceToNextQuestion();
        }, 800);
      }
    },
    [advanceToNextQuestion, context, settings.immediateRef]
  );

  const handleOptionSelect = useCallback(
    (optionId: string) => {
      if (phaseRef.current !== 'answering') return;
      const result = gradeOptionSubmission(questionRef.current, optionId);
      if (!result) return;
      finalizeGrading(result.isCorrect, result.userMidis, optionId);
    },
    [finalizeGrading]
  );

  const handleInstrumentNoteInput = useCallback(
    (midi: number, velocity = 0.85, allowToggleDeselect = false) => {
      triggerNoteDown(midi, velocity);
      context.triggerHaptic('tap');

      if (phaseRef.current !== 'answering') {
        return;
      }

      const q = questionRef.current;
      const result = absorbAndCollectNote(
        selectedMidisRef.current,
        midi,
        q,
        settings.immediateRef.current.hintRootOnInstrument,
        allowToggleDeselect
      );

      if (result.status === 'absorbed-root' || result.status === 'duplicate') {
        return;
      }

      selectedMidisRef.current = result.nextList;
      setSelectedMidis(result.nextList);

      if (result.status === 'ready') {
        const isCorrect = gradeInstrumentSubmission(q, result.submittedMidis);
        finalizeGrading(isCorrect, result.submittedMidis);
      }
    },
    [context, finalizeGrading, settings.immediateRef, triggerNoteDown]
  );

  const clearSelectedNotes = useCallback(() => {
    selectedMidisRef.current = [];
    setSelectedMidis([]);
  }, []);

  // 仅订阅输入总线事件（input.init() 由宿主外壳统一管理一次，彻底修复设置变更重复初始化 MIDI 的 Bug）
  useEffect(() => {
    const offNoteOn = context.input.onNoteOn((ev) => {
      handleInstrumentNoteInput(ev.midi, ev.velocity, false);
    });
    const offNoteOff = context.input.onNoteOff((ev) => {
      triggerNoteUp(ev.midi);
    });

    const offShortcut = context.platform.supportsKeyboardShortcuts
      ? context.input.onShortcut((action) => {
          if (action.type === 'replay') {
            replayCurrentQuestion();
          } else if (action.type === 'reference') {
            playReferenceAudio(questionRef.current, settings.activeNextRef.current.referenceMode);
          } else if (action.type === 'next') {
            advanceToNextQuestion();
          } else if (action.type === 'option') {
            const opt = questionRef.current.options[action.index];
            if (opt && settings.immediateRef.current.answerView === 'buttons') {
              handleOptionSelect(opt.id);
            }
          }
        })
      : () => {};

    return () => {
      offNoteOn();
      offNoteOff();
      offShortcut();
    };
  }, [
    context.input,
    context.platform.supportsKeyboardShortcuts,
    advanceToNextQuestion,
    handleInstrumentNoteInput,
    handleOptionSelect,
    playReferenceAudio,
    replayCurrentQuestion,
    settings.activeNextRef,
    settings.immediateRef,
    triggerNoteUp,
  ]);

  const toggleCustomItem = useCallback(
    (kind: 'interval' | 'chord', itemId: string) => {
      const current =
        kind === 'interval'
          ? settings.pendingNext.customIntervals
          : settings.pendingNext.customChords;
      const exists = current.includes(itemId);
      const nextList = exists
        ? current.length > 1
          ? current.filter((x) => x !== itemId)
          : current
        : [...current, itemId];

      if (kind === 'interval') {
        settings.updateNext({ difficulty: 'custom', customIntervals: nextList });
      } else {
        settings.updateNext({ difficulty: 'custom', customChords: nextList });
      }
    },
    [settings]
  );

  const effectiveClef = useMemo(
    () => resolveEffectiveClef(settings.immediate.staffClefPolicy, context.activeInstrument),
    [settings.immediate.staffClefPolicy, context.activeInstrument]
  );

  const { midiHighlights, staffNotes } = useMemo(
    () =>
      deriveEarVisualState(
        question,
        settings.immediate.hintRootOnInstrument,
        feedback,
        selectedMidis
      ),
    [question, settings.immediate.hintRootOnInstrument, feedback, selectedMidis]
  );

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
        hotkey: context.platform.supportsKeyboardShortcuts ? HOTKEY_LABELS[idx] : undefined,
        status,
      };
    });
  }, [question, feedback, context.platform.supportsKeyboardShortcuts]);

  const requiredRemainingCount = getRequiredNoteCount(
    question,
    settings.immediate.hintRootOnInstrument
  );

  return {
    question,
    feedback,
    selectedMidis,
    activeHeldMidis,
    activeSettings: settings.activeNext,
    pendingSettings: settings.pendingNext,
    immediate: settings.immediate,
    hasPendingChanges: settings.hasPendingChanges,
    effectiveClef,
    midiHighlights,
    staffNotes,
    optionButtonItems,
    requiredRemainingCount,
    updateNextSettings: settings.updateNext,
    updateImmediate: settings.updateImmediate,
    toggleCustomItem,
    replayCurrentQuestion,
    playReferenceAudio,
    playMineComparison,
    advanceToNextQuestion,
    handleOptionSelect,
    handleInstrumentNoteInput,
    handleInstrumentNoteRelease: triggerNoteUp,
    clearSelectedNotes,
  };
}
