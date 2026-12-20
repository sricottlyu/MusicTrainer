import React, { useCallback, useRef } from 'react';
import type { ScrollMetrics } from './useScrollEdgeFade';

export interface InstrumentScrollMinimapProps {
  metrics: ScrollMetrics;
  startLabel: string;
  endLabel: string;
  ariaLabel?: string;
  onSeekRatio: (ratio: number) => void;
  testId?: string;
}

/**
 * 钢琴窗 / 吉他指板全景迷你拖动滑轨条
 * 允许在手机触屏上单指自由快速拖动定位音区与品位，完全不触碰下方琴键或琴弦
 */
export const InstrumentScrollMinimap: React.FC<InstrumentScrollMinimapProps> = ({
  metrics,
  startLabel,
  endLabel,
  ariaLabel = '快速定位滑动条',
  onSeekRatio,
  testId = 'instrument-scroll-minimap',
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const track = trackRef.current;
      if (!track) return;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return;

      const thumbFrac = metrics.viewportRatio;
      const usableWidth = Math.max(1, rect.width * (1 - thumbFrac));
      const rawLeft = clientX - rect.left - (rect.width * thumbFrac) / 2;
      const nextRatio = Math.min(1, Math.max(0, rawLeft / usableWidth));
      onSeekRatio(nextRatio);
    },
    [metrics.viewportRatio, onSeekRatio]
  );

  if (!metrics.canScroll) {
    return null;
  }

  const thumbWidthPct = Math.max(10, Math.min(100, metrics.viewportRatio * 100));
  const thumbLeftPct = metrics.scrollRatio * (100 - thumbWidthPct);

  return (
    <div className="mt-minimap-row" data-testid={testId}>
      <span className="mt-minimap-label">{startLabel}</span>
      <div
        ref={trackRef}
        role="slider"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(metrics.scrollRatio * 100)}
        tabIndex={0}
        className="mt-minimap-track"
        onPointerDown={(e) => {
          draggingRef.current = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // 部分测试环境不支持 pointer capture
          }
          seekFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          seekFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        <div
          className="mt-minimap-thumb"
          style={{
            width: `${thumbWidthPct}%`,
            left: `${thumbLeftPct}%`,
          }}
        />
      </div>
      <span className="mt-minimap-label">{endLabel}</span>
    </div>
  );
};
