import React from 'react';
import type { WidgetHighlightStatus } from './types';

export interface OptionButtonItem {
  id: string;
  label: string;
  subLabel?: string;
  hotkey?: string;
  status?: WidgetHighlightStatus;
  disabled?: boolean;
}

export interface OptionGridProps {
  options: readonly OptionButtonItem[];
  columns?: number;
  disabled?: boolean;
  /** 是否显示按键角标（移动端触屏传 false，隐藏键盘数字提示） */
  showHotkeys?: boolean;
  onSelect: (optionId: string) => void;
  className?: string;
}

/**
 * 多样式选择题作答按钮网格组件（支持可选数字/符号快捷键角标与红绿判分高亮态）
 */
export const OptionGrid: React.FC<OptionGridProps> = ({
  options,
  columns,
  disabled = false,
  showHotkeys = true,
  onSelect,
  className = '',
}) => {
  const gridStyle: React.CSSProperties = columns
    ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
    : {};

  return (
    <div className={`mt-option-grid ${className}`.trim()} style={gridStyle}>
      {options.map((opt) => {
        const status = opt.status ?? 'default';
        const isDisabled = disabled || opt.disabled;
        return (
          <button
            key={opt.id}
            type="button"
            disabled={isDisabled}
            data-testid={`option-btn-${opt.id}`}
            className={`mt-option-btn status-${status}`}
            onClick={() => {
              if (!isDisabled) onSelect(opt.id);
            }}
          >
            {showHotkeys && opt.hotkey && <span className="mt-option-hotkey">{opt.hotkey}</span>}
            <span className="mt-option-label">{opt.label}</span>
            {opt.subLabel && <span className="mt-option-sublabel">{opt.subLabel}</span>}
          </button>
        );
      })}
    </div>
  );
};
