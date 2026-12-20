import React, { useEffect, useState } from 'react';
import type { PluginContext } from '../../core/plugin-system';
import { AnswerDeck } from './components/AnswerDeck';
import { EarTrainerToolbar } from './components/EarTrainerToolbar';
import { PromptAndStaffDeck } from './components/PromptAndStaffDeck';
import { useEarTrainerController } from './useEarTrainerController';

export interface EarTrainerPluginProps {
  context: PluginContext;
}

function useIsCompactLayout(isTouchPrimary: boolean): boolean {
  const [compact, setCompact] = useState(() => {
    if (isTouchPrimary) return true;
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    if (isTouchPrimary) {
      setCompact(true);
      return;
    }
    const check = () => setCompact(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [isTouchPrimary]);

  return compact;
}

/**
 * 综合练耳插件主视图（薄组装层：控制器逻辑与 3 个子区域完全解耦）
 */
export const EarTrainerPlugin: React.FC<EarTrainerPluginProps> = ({ context }) => {
  const isCompactLayout = useIsCompactLayout(context.platform.isTouchPrimary);
  const ctrl = useEarTrainerController(context);

  return (
    <div
      className={`et-stage ${isCompactLayout ? 'is-compact' : ''}`.trim()}
      data-testid="ear-trainer-stage"
      data-target-midis={ctrl.question.targetNotes.map((n) => n.midi).join(',')}
      data-correct-option-id={ctrl.question.correctOptionId}
    >
      <EarTrainerToolbar
        question={ctrl.question}
        activeSettings={ctrl.activeSettings}
        pendingSettings={ctrl.pendingSettings}
        immediate={ctrl.immediate}
        hasPendingChanges={ctrl.hasPendingChanges}
        isCompactLayout={isCompactLayout}
        registerBackHandler={context.registerBackHandler}
        onUpdateNext={ctrl.updateNextSettings}
        onUpdateImmediate={ctrl.updateImmediate}
        onReplayWithMode={(playMode) => ctrl.replayCurrentQuestion(playMode)}
        onToggleCustomItem={ctrl.toggleCustomItem}
        onClearSelectedNotes={ctrl.clearSelectedNotes}
        onApplyNow={ctrl.advanceToNextQuestion}
      />

      <PromptAndStaffDeck
        question={ctrl.question}
        activeSettings={ctrl.activeSettings}
        immediate={ctrl.immediate}
        feedback={ctrl.feedback}
        selectedMidis={ctrl.selectedMidis}
        requiredRemainingCount={ctrl.requiredRemainingCount}
        effectiveClef={ctrl.effectiveClef}
        staffNotes={ctrl.staffNotes}
        showShortcuts={context.platform.supportsKeyboardShortcuts}
        isTouchPrimary={context.platform.isTouchPrimary}
        isCompactLayout={isCompactLayout}
        onReplay={() => ctrl.replayCurrentQuestion()}
        onPlayReference={() =>
          ctrl.playReferenceAudio(ctrl.question, ctrl.activeSettings.referenceMode)
        }
        onNext={ctrl.advanceToNextQuestion}
        onClearSelected={ctrl.clearSelectedNotes}
        onPlayMine={ctrl.playMineComparison}
        onUpdateClefPolicy={(staffClefPolicy) => ctrl.updateImmediate({ staffClefPolicy })}
      />

      <AnswerDeck
        question={ctrl.question}
        immediate={ctrl.immediate}
        optionButtonItems={ctrl.optionButtonItems}
        midiHighlights={ctrl.midiHighlights}
        activeHeldMidis={ctrl.activeHeldMidis}
        disabledOptions={ctrl.feedback !== null}
        showHotkeys={context.platform.supportsKeyboardShortcuts}
        isTouchPrimary={context.platform.isTouchPrimary}
        onSelectOption={ctrl.handleOptionSelect}
        onInstrumentNoteDown={(midi) => ctrl.handleInstrumentNoteInput(midi, 0.85, true)}
        onInstrumentNoteUp={ctrl.handleInstrumentNoteRelease}
      />
    </div>
  );
};
