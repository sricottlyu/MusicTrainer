import React, { useEffect, useState } from 'react';
import {
  CHORD_QUALITY_SPECS,
  CORE_INTERVAL_IDS,
  INTERVAL_SPECS,
} from '../../../core/music-theory';
import {
  CompactSelect,
  SegmentedPills,
  ToggleChip,
} from '../../../core/widgets';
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
} from '../types';

export interface EarTrainerToolbarProps {
  question: GeneratedEarQuestion;
  activeSettings: NextQuestionSettings;
  pendingSettings: NextQuestionSettings;
  immediate: ImmediateViewSettings;
  hasPendingChanges: boolean;
  isCompactLayout: boolean;
  registerBackHandler: (handler: () => boolean) => () => void;
  onUpdateNext: (patch: Partial<NextQuestionSettings>) => void;
  onUpdateImmediate: (patch: Partial<ImmediateViewSettings>) => void;
  onReplayWithMode: (playMode: ImmediateViewSettings['playMode']) => void;
  onToggleCustomItem: (kind: 'interval' | 'chord', itemId: string) => void;
  onClearSelectedNotes: () => void;
  onApplyNow: () => void;
}

/**
 * 练耳常驻参数工具栏：
 * - 桌面端：两行结构化“出题 / 交互”对齐工具栏
 * - Android / 窄屏端：常驻高频“题型 + 作答 + 参数抽屉”条，抽屉展开时接入 Android 返回键优先收起
 */
export const EarTrainerToolbar: React.FC<EarTrainerToolbarProps> = ({
  question,
  activeSettings,
  pendingSettings,
  immediate,
  hasPendingChanges,
  isCompactLayout,
  registerBackHandler,
  onUpdateNext,
  onUpdateImmediate,
  onReplayWithMode,
  onToggleCustomItem,
  onClearSelectedNotes,
  onApplyNow,
}) => {
  const [showCustomDrawer, setShowCustomDrawer] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Android 返回键优先收起移动端参数抽屉
  useEffect(() => {
    if (!isCompactLayout || !mobileDrawerOpen) return;
    return registerBackHandler(() => {
      setMobileDrawerOpen(false);
      return true;
    });
  }, [isCompactLayout, mobileDrawerOpen, registerBackHandler]);

  const renderQuestionRow = () => (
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
          onChange={(mode) => onUpdateNext({ mode })}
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
            onUpdateNext({ difficulty });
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
          onChange={(keyMode) => onUpdateNext({ keyMode })}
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
          onChange={(rangePreset) => onUpdateNext({ rangePreset })}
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
          onChange={(referenceMode) => onUpdateNext({ referenceMode })}
        />
      </div>

      <div className="et-row-right">
        <ToggleChip
          label="弱项自适应"
          testId="adaptive-chip"
          checked={pendingSettings.selectionStrategy === 'adaptive'}
          pendingBadge={pendingSettings.selectionStrategy !== activeSettings.selectionStrategy}
          onChange={(checked) =>
            onUpdateNext({ selectionStrategy: checked ? 'adaptive' : 'uniform' })
          }
        />

        {pendingSettings.mode === 'interval' && (
          <ToggleChip
            label="含下行音程"
            testId="descending-chip"
            checked={pendingSettings.allowDescending}
            pendingBadge={pendingSettings.allowDescending !== activeSettings.allowDescending}
            onChange={(allowDescending) => onUpdateNext({ allowDescending })}
          />
        )}

        {pendingSettings.mode === 'chord' && (
          <ToggleChip
            label="含和弦转位"
            testId="inversion-chip"
            checked={pendingSettings.allowInversions}
            pendingBadge={pendingSettings.allowInversions !== activeSettings.allowInversions}
            onChange={(allowInversions) => onUpdateNext({ allowInversions })}
          />
        )}
      </div>
    </div>
  );

  const renderInteractionRow = () => (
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
            { value: 'piano', label: isCompactLayout ? '钢琴窗' : '钢琴窗 (+MIDI)' },
            { value: 'fretboard', label: '吉他指板' },
          ]}
          onChange={(answerView) => onUpdateImmediate({ answerView })}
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
              onUpdateImmediate({ playMode });
              onReplayWithMode(playMode);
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
          onChange={(labelMode) => onUpdateImmediate({ labelMode })}
        />
      </div>

      <div className="et-row-right">
        {immediate.answerView !== 'buttons' && question.mode !== 'single-note' && (
          <ToggleChip
            label="提示根音"
            testId="hint-root-chip"
            checked={immediate.hintRootOnInstrument}
            onChange={(hintRootOnInstrument) => {
              onClearSelectedNotes();
              onUpdateImmediate({ hintRootOnInstrument });
            }}
          />
        )}

        <ToggleChip
          label="五线谱联觉"
          testId="staff-toggle-chip"
          checked={immediate.showStaff}
          onChange={(showStaff) => onUpdateImmediate({ showStaff })}
        />

        {immediate.answerView === 'fretboard' && (
          <ToggleChip
            label="显示品数"
            testId="fretnum-chip"
            checked={immediate.showFretNumbers}
            onChange={(showFretNumbers) => onUpdateImmediate({ showFretNumbers })}
          />
        )}

        <ToggleChip
          label="答对自动下一题"
          testId="auto-next-chip"
          checked={immediate.autoAdvanceOnCorrect}
          onChange={(autoAdvanceOnCorrect) => onUpdateImmediate({ autoAdvanceOnCorrect })}
        />
      </div>
    </div>
  );

  const renderCustomDrawer = () =>
    showCustomDrawer &&
    pendingSettings.mode !== 'single-note' && (
      <div className="et-custom-drawer">
        {pendingSettings.mode === 'interval'
          ? CORE_INTERVAL_IDS.map((id) => {
              const checked = pendingSettings.customIntervals.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  className={`et-chip ${checked ? 'is-checked' : ''}`}
                  onClick={() => onToggleCustomItem('interval', id)}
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
                  onClick={() => onToggleCustomItem('chord', cs.id)}
                >
                  {cs.nameZh}
                </button>
              );
            })}
      </div>
    );

  const renderPendingBanner = () =>
    hasPendingChanges && (
      <div className="et-pending-banner" data-testid="pending-settings-banner">
        <span>新出题参数已保存，将在进入下一题时无缝生效</span>
        <button type="button" className="et-apply-now-link" onClick={onApplyNow}>
          立即换新题
        </button>
      </div>
    );

  // ==================== 移动端 / 触屏紧凑工具栏 + 可折叠参数抽屉 ====================
  if (isCompactLayout) {
    return (
      <section className="et-settings-bar is-compact" data-testid="ear-toolbar-compact">
        <div className="et-mobile-quick-row">
          <SegmentedPills<EarTrainingMode>
            variant="primary"
            testIdPrefix="mode-pill"
            value={pendingSettings.mode}
            pendingBadge={pendingSettings.mode !== activeSettings.mode}
            options={[
              { value: 'single-note', label: '单音' },
              { value: 'interval', label: '音程' },
              { value: 'chord', label: '和弦' },
            ]}
            onChange={(mode) => onUpdateNext({ mode })}
          />

          <SegmentedPills<AnswerViewMode>
            variant="subtle"
            testIdPrefix="view-pill"
            value={immediate.answerView}
            options={[
              { value: 'buttons', label: '按钮' },
              { value: 'piano', label: '钢琴' },
              { value: 'fretboard', label: '指板' },
            ]}
            onChange={(answerView) => onUpdateImmediate({ answerView })}
          />

          <button
            type="button"
            data-testid="mobile-params-toggle"
            className={`et-mobile-params-btn ${mobileDrawerOpen ? 'is-open' : ''}`}
            onClick={() => setMobileDrawerOpen((open) => !open)}
          >
            <span>{mobileDrawerOpen ? '收起' : '参数'}</span>
            {hasPendingChanges && <em className="mt-pending-dot" title="已挂起，下一题生效" />}
          </button>
        </div>

        {mobileDrawerOpen && (
          <div className="et-mobile-drawer" data-testid="mobile-params-drawer">
            {renderQuestionRow()}
            {renderInteractionRow()}
            {renderCustomDrawer()}
          </div>
        )}

        {renderPendingBanner()}
      </section>
    );
  }

  // ==================== Windows 桌面端完整两行对齐工具栏 ====================
  return (
    <section className="et-settings-bar">
      {renderQuestionRow()}
      {renderInteractionRow()}
      {renderCustomDrawer()}
      {renderPendingBanner()}
    </section>
  );
};
