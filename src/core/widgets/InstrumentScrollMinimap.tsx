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

const DIRECTION_LOCK_THRESHOLD_PX = 6;

interface TouchGestureState {
  pointerId: number;
  startX: number;
  startY: number;
  mode: 'pending' | 'horizontal-scrub' | 'vertical-scroll';
}

/**
 * 钢琴窗 / 吉他指板全景迷你拖动滑轨条
 * - 鼠标：pointerDown 立即捕获拖动
 * - 触屏：方向锁消歧，纵向滑动直接放行页面上下滚屏，横向拖动才接管滑轨定位，原地轻点直接跳转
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
  const mouseDraggingRef = useRef(false);
  const touchGestureRef = useRef<TouchGestureState | null>(null);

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
          if (e.pointerType !== 'touch') {
            mouseDraggingRef.current = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // 部分测试环境不支持 pointer capture
            }
            seekFromClientX(e.clientX);
            return;
          }

          // 触屏不立刻抢占 pointer capture，也不立刻跳转，等待位移方向判断
          touchGestureRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            mode: 'pending',
          };
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== 'touch') {
            if (!mouseDraggingRef.current) return;
            seekFromClientX(e.clientX);
            return;
          }

          const g = touchGestureRef.current;
          if (!g || g.pointerId !== e.pointerId) return;

          if (g.mode === 'pending') {
            const dx = Math.abs(e.clientX - g.startX);
            const dy = Math.abs(e.clientY - g.startY);
            if (dy > DIRECTION_LOCK_THRESHOLD_PX && dy > dx) {
              // 纵向意图明确：交还浏览器原生 pan-y 滚屏
              g.mode = 'vertical-scroll';
              return;
            }
            if (dx > DIRECTION_LOCK_THRESHOLD_PX && dx >= dy) {
              g.mode = 'horizontal-scrub';
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // 忽略不支持 pointer capture 的测试环境
              }
              seekFromClientX(e.clientX);
            }
            return;
          }

          if (g.mode === 'horizontal-scrub') {
            seekFromClientX(e.clientX);
          }
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== 'touch') {
            mouseDraggingRef.current = false;
            return;
          }

          const g = touchGestureRef.current;
          touchGestureRef.current = null;
          if (g && g.pointerId === e.pointerId && g.mode === 'pending') {
            // 原地轻点滑轨：直接跳转定位
            seekFromClientX(e.clientX);
          }
        }}
        onPointerCancel={(e) => {
          if (e.pointerType !== 'touch') {
            mouseDraggingRef.current = false;
            return;
          }
          if (touchGestureRef.current?.pointerId === e.pointerId) {
            touchGestureRef.current = null;
          }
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
