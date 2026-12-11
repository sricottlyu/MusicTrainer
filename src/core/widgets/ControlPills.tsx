import React from 'react';

export interface PillOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedPillsProps<T extends string> {
  label?: string;
  options: readonly PillOption<T>[];
  value: T;
  onChange: (next: T) => void;
  variant?: 'primary' | 'subtle';
  pendingBadge?: boolean;
  testIdPrefix?: string;
}

/**
 * 常驻流式参数胶囊切换器（区分主次层级，避免满屏亮蓝色过载）
 */
export function SegmentedPills<T extends string>({
  label,
  options,
  value,
  onChange,
  variant = 'subtle',
  pendingBadge = false,
  testIdPrefix = 'pill',
}: SegmentedPillsProps<T>): React.ReactElement {
  return (
    <div className="mt-pill-group">
      {label && (
        <span className="mt-pill-group-label">
          {label}
          {pendingBadge && <em className="mt-pending-dot" title="已挂起，下一题生效" />}
        </span>
      )}
      <div className={`mt-pill-track variant-${variant}`}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              data-testid={`${testIdPrefix}-${opt.value}`}
              className={`mt-pill-item ${active ? 'is-active' : ''}`}
              onClick={() => onChange(opt.value)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface CompactSelectProps<T extends string> {
  label?: string;
  options: readonly PillOption<T>[];
  value: T;
  onChange: (next: T) => void;
  pendingBadge?: boolean;
  testId?: string;
}

/**
 * 紧凑下拉选择器（适用于调性、音域、参考音等多枚举低频参数，节省横向排布空间）
 */
export function CompactSelect<T extends string>({
  label,
  options,
  value,
  onChange,
  pendingBadge = false,
  testId,
}: CompactSelectProps<T>): React.ReactElement {
  return (
    <label className="mt-compact-select-group">
      {label && (
        <span className="mt-pill-group-label">
          {label}
          {pendingBadge && <em className="mt-pending-dot" title="已挂起，下一题生效" />}
        </span>
      )}
      <select
        aria-label={label}
        data-testid={testId}
        className="mt-compact-select"
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface ToggleChipProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  pendingBadge?: boolean;
  testId?: string;
}

/**
 * 单键状态开关芯片（替代冗余的“开 / 关”双按钮胶囊，紧凑且状态一目了然）
 */
export const ToggleChip: React.FC<ToggleChipProps> = ({
  label,
  checked,
  onChange,
  pendingBadge = false,
  testId,
}) => {
  return (
    <button
      type="button"
      aria-pressed={checked}
      data-testid={testId}
      className={`mt-toggle-chip ${checked ? 'is-checked' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="mt-toggle-dot" />
      <span>{label}</span>
      {pendingBadge && <em className="mt-pending-dot" title="已挂起，下一题生效" />}
    </button>
  );
};
