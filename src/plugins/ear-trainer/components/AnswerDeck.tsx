import React from 'react';
import {
  GuitarFretboardWindow,
  OptionGrid,
  PianoRollWindow,
  type OptionButtonItem,
  type WidgetHighlightStatus,
} from '../../../core/widgets';
import type { GeneratedEarQuestion, ImmediateViewSettings } from '../types';

export interface AnswerDeckProps {
  question: GeneratedEarQuestion;
  immediate: ImmediateViewSettings;
  optionButtonItems: readonly OptionButtonItem[];
  midiHighlights: Readonly<Record<number, WidgetHighlightStatus>>;
  activeHeldMidis: ReadonlySet<number>;
  disabledOptions: boolean;
  showHotkeys: boolean;
  isTouchPrimary: boolean;
  onSelectOption: (optionId: string) => void;
  onInstrumentNoteDown: (midi: number) => void;
  onInstrumentNoteUp: (midi: number) => void;
}

/**
 * 练耳自由作答区：按当前视图模式挂载选项按钮网格、滑动钢琴窗或滑动吉他指板
 */
export const AnswerDeck: React.FC<AnswerDeckProps> = ({
  question,
  immediate,
  optionButtonItems,
  midiHighlights,
  activeHeldMidis,
  disabledOptions,
  showHotkeys,
  isTouchPrimary,
  onSelectOption,
  onInstrumentNoteDown,
  onInstrumentNoteUp,
}) => {
  return (
    <section className="et-answer-deck">
      {immediate.answerView === 'buttons' && (
        <OptionGrid
          options={optionButtonItems}
          disabled={disabledOptions}
          showHotkeys={showHotkeys}
          onSelect={onSelectOption}
        />
      )}

      {immediate.answerView === 'piano' && (
        <PianoRollWindow
          keyId={question.keyId}
          labelMode={immediate.labelMode}
          highlights={midiHighlights}
          activeMidis={activeHeldMidis}
          isTouchPrimary={isTouchPrimary}
          onNoteDown={onInstrumentNoteDown}
          onNoteUp={onInstrumentNoteUp}
        />
      )}

      {immediate.answerView === 'fretboard' && (
        <GuitarFretboardWindow
          keyId={question.keyId}
          showFretNumbers={immediate.showFretNumbers}
          labelMode={immediate.labelMode}
          midiHighlights={midiHighlights}
          activeMidis={activeHeldMidis}
          isTouchPrimary={isTouchPrimary}
          onFretDown={({ midi }) => onInstrumentNoteDown(midi)}
          onFretUp={({ midi }) => onInstrumentNoteUp(midi)}
        />
      )}
    </section>
  );
};
