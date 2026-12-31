import React from 'react';
import { formatSpelledNote, KEY_SIGNATURE_SPECS } from '../../../core/music-theory';
import { StaffWidget, type StaffClefMode, type StaffNoteItem } from '../../../core/widgets';
import { isUnisonPossible, type EarFeedbackState } from '../grading';
import type {
  GeneratedEarQuestion,
  ImmediateViewSettings,
  NextQuestionSettings,
} from '../types';

export interface PromptAndStaffDeckProps {
  question: GeneratedEarQuestion;
  activeSettings: NextQuestionSettings;
  immediate: ImmediateViewSettings;
  feedback: EarFeedbackState | null;
  selectedMidis: readonly number[];
  requiredRemainingCount: number;
  effectiveClef: StaffClefMode;
  staffNotes: readonly StaffNoteItem[];
  showShortcuts: boolean;
  isTouchPrimary: boolean;
  isCompactLayout: boolean;
  onReplay: () => void;
  onPlayReference: () => void;
  onNext: () => void;
  onClearSelected: () => void;
  onPlayMine: () => void;
  onUpdateClefPolicy: (policy: ImmediateViewSettings['staffClefPolicy']) => void;
}

/**
 * 题目播控卡片 + 可选五线谱联觉面板
 */
export const PromptAndStaffDeck: React.FC<PromptAndStaffDeckProps> = ({
  question,
  activeSettings,
  immediate,
  feedback,
  selectedMidis,
  requiredRemainingCount,
  effectiveClef,
  staffNotes,
  showShortcuts,
  isTouchPrimary,
  isCompactLayout,
  onReplay,
  onPlayReference,
  onNext,
  onClearSelected,
  onPlayMine,
  onUpdateClefPolicy,
}) => {
  const answerDeviceText =
    immediate.answerView === 'piano'
      ? isTouchPrimary
        ? '钢琴窗'
        : '钢琴窗（或外接 MIDI 真琴）'
      : '吉他指板';

  return (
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
          <button type="button" className="et-primary-btn" onClick={onReplay}>
            ▶ {isCompactLayout ? '重播' : '重播题目'} {showShortcuts && <kbd>Space</kbd>}
          </button>
          {activeSettings.referenceMode !== 'none' && (
            <button type="button" className="et-secondary-btn" onClick={onPlayReference}>
              ♫ {isCompactLayout ? '参考音' : '听参考音'} {showShortcuts && <kbd>R</kbd>}
            </button>
          )}
          <button
            type="button"
            data-testid="next-question-btn"
            className="et-ghost-btn"
            onClick={onNext}
          >
            下一题 → {showShortcuts && <kbd>Enter</kbd>}
          </button>
        </div>

        {!feedback && immediate.answerView !== 'buttons' && (
          <div className="et-instrument-progress">
            <span>
              请在{answerDeviceText}上按出听到的音
              {question.mode !== 'single-note' && immediate.hintRootOnInstrument
                ? `（蓝色基准根音 ${formatSpelledNote(question.rootNote, true)} 已标出，还需选 ${
                    requiredRemainingCount - selectedMidis.length
                  } 个音）`
                : isUnisonPossible(question) && selectedMidis.length === 1
                  ? '（已选 1 / 2 个音，再按同音可提交纯一度）'
                  : `（已选 ${selectedMidis.length} / ${requiredRemainingCount} 个音）`}
            </span>
            {selectedMidis.length > 0 && (
              <button type="button" className="et-clear-link" onClick={onClearSelected}>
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
                onClick={onPlayMine}
              >
                🔊 听我的答案
              </button>
              <button
                type="button"
                data-testid="ab-play-correct-btn"
                className="et-ab-btn is-green"
                onClick={onReplay}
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
                onUpdateClefPolicy(e.target.value as ImmediateViewSettings['staffClefPolicy'])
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
            compact={isCompactLayout}
          />
        </div>
      )}
    </section>
  );
};
