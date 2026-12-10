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
  pendingBadge?: boolean;
  testIdPrefix?: string;
}

/**
 * 常驻流式参数胶囊切换器（无弹窗，点击即刻切换或挂起至下一题）
 */
export function SegmentedPills<T extends string>({
  label,
  options,
  value,
  onChange,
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
      <div className="mt-pill-track">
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
