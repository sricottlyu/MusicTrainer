import { useCallback, useEffect, useRef, useState } from 'react';

export interface ScrollEdgeFadeState {
  left: boolean;
  right: boolean;
}

export interface ScrollMetrics {
  scrollRatio: number; // 0 ~ 1（当前滚动左边缘占可滚动总范围的比例）
  viewportRatio: number; // 0 ~ 1（可视宽度占内容总宽度的比例）
  canScroll: boolean;
}

/**
 * 共享横向滚动视口边缘渐变遮罩与比例滑轨联动 Hook
 * - 自动在滑到左/右尽头时收起对应侧淡出遮罩
 * - 接入 ResizeObserver，确保窗口缩放或手机横竖屏旋转时遮罩与滑块精准同步
 */
export function useScrollEdgeFade<T extends HTMLElement>(deps: readonly unknown[] = []) {
  const viewportRef = useRef<T | null>(null);
  const [fadeState, setFadeState] = useState<ScrollEdgeFadeState>({
    left: false,
    right: true,
  });
  const [scrollMetrics, setScrollMetrics] = useState<ScrollMetrics>({
    scrollRatio: 0,
    viewportRatio: 0.35,
    canScroll: true,
  });

  const updateEdgeFade = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const left = el.scrollLeft > 2;
    const right = maxScroll > 2 && el.scrollLeft < maxScroll - 2;
    setFadeState((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));

    const canScroll = maxScroll > 2;
    const scrollRatio = canScroll ? Math.min(1, Math.max(0, el.scrollLeft / maxScroll)) : 0;
    const viewportRatio =
      el.scrollWidth > 0 ? Math.min(1, Math.max(0.08, el.clientWidth / el.scrollWidth)) : 1;

    setScrollMetrics((prev) => {
      if (
        prev.canScroll === canScroll &&
        Math.abs(prev.scrollRatio - scrollRatio) < 0.005 &&
        Math.abs(prev.viewportRatio - viewportRatio) < 0.005
      ) {
        return prev;
      }
      return { scrollRatio, viewportRatio, canScroll };
    });
  }, []);

  const scrollToPixel = useCallback(
    (targetLeft: number, smooth = false) => {
      const el = viewportRef.current;
      if (!el) return;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const clamped = maxScroll > 0 ? Math.min(maxScroll, Math.max(0, targetLeft)) : Math.max(0, targetLeft);
      if (typeof el.scrollTo === 'function') {
        el.scrollTo({ left: clamped, behavior: smooth ? 'smooth' : 'auto' });
      } else {
        el.scrollLeft = clamped;
      }
      updateEdgeFade();
    },
    [updateEdgeFade]
  );

  const scrollToRatio = useCallback(
    (ratio: number) => {
      const el = viewportRef.current;
      if (!el) return;
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const clampedRatio = Math.min(1, Math.max(0, ratio));
      el.scrollLeft = clampedRatio * maxScroll;
      updateEdgeFade();
    },
    [updateEdgeFade]
  );

  const handleWheelScroll = useCallback(
    (e: React.WheelEvent<T>) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.currentTarget.scrollLeft += e.deltaY;
        updateEdgeFade();
      }
    },
    [updateEdgeFade]
  );

  useEffect(() => {
    updateEdgeFade();
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => updateEdgeFade());
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateEdgeFade, ...deps]);

  const maskClass =
    fadeState.left && fadeState.right
      ? 'mt-mask-both'
      : fadeState.left
        ? 'mt-mask-left'
        : fadeState.right
          ? 'mt-mask-right'
          : 'mt-mask-none';

  return {
    viewportRef,
    fadeState,
    maskClass,
    scrollMetrics,
    updateEdgeFade,
    scrollToPixel,
    scrollToRatio,
    handleWheelScroll,
  };
}
