import type React from 'react';
import { useCallback, useEffect, useRef } from 'react';

const TOUCH_HOLD_CONFIRM_MS = 110;
const TOUCH_MOVE_CANCEL_PX = 8;
const TOUCH_TAP_RELEASE_MS = 260;

interface ActiveTouchRecord<K> {
  itemKey: K;
  startX: number;
  startY: number;
  confirmed: boolean;
  cancelledByMove: boolean;
  confirmTimer: ReturnType<typeof setTimeout> | null;
}

export interface UseTouchSafePressOptions<K> {
  onPressStart: (itemKey: K) => void;
  onPressEnd: (itemKey: K) => void;
}

/**
 * 鼠标零延迟 + 触屏多指智能防误触按压 Hook
 * - 鼠标/手写笔：pointerDown 立即触发 onPressStart，pointerUp/Leave/Cancel 立即触发 onPressEnd
 * - 触摸屏：按 pointerId 独立跟踪多根手指（支持多指同时按和弦）
 *   - 85ms 内位移 > 10px 判定为横向滑动滚动，取消触发实现 0 误触
 *   - 85ms 原地按住立即发声延音，直到松手再止音
 *   - 85ms 内未移动即轻点抬起：立即发声并在 260ms 后自动释放，声音清晰饱满
 */
export function useTouchSafePress<K>({ onPressStart, onPressEnd }: UseTouchSafePressOptions<K>) {
  const startRef = useRef(onPressStart);
  const endRef = useRef(onPressEnd);
  startRef.current = onPressStart;
  endRef.current = onPressEnd;

  const activePointersRef = useRef<Map<number, ActiveTouchRecord<K>>>(new Map());
  const activeMouseKeysRef = useRef<Set<K>>(new Set());
  const tapReleaseTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const pointers = activePointersRef.current;
    const tapTimers = tapReleaseTimersRef.current;
    const mouseKeys = activeMouseKeysRef.current;
    return () => {
      for (const rec of pointers.values()) {
        if (rec.confirmTimer) clearTimeout(rec.confirmTimer);
      }
      pointers.clear();
      for (const t of tapTimers) {
        clearTimeout(t);
      }
      tapTimers.clear();
      mouseKeys.clear();
    };
  }, []);

  const handlePointerDown = useCallback((itemKey: K, e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') {
      activeMouseKeysRef.current.add(itemKey);
      startRef.current(itemKey);
      return;
    }

    const pointerId = e.pointerId;
    const prev = activePointersRef.current.get(pointerId);
    if (prev?.confirmTimer) {
      clearTimeout(prev.confirmTimer);
    }

    const record: ActiveTouchRecord<K> = {
      itemKey,
      startX: e.clientX,
      startY: e.clientY,
      confirmed: false,
      cancelledByMove: false,
      confirmTimer: null,
    };

    record.confirmTimer = setTimeout(() => {
      record.confirmTimer = null;
      if (record.cancelledByMove || activePointersRef.current.get(pointerId) !== record) return;
      record.confirmed = true;
      startRef.current(itemKey);
    }, TOUCH_HOLD_CONFIRM_MS);

    activePointersRef.current.set(pointerId, record);
  }, []);

  const handlePointerMove = useCallback((itemKey: K, e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') return;
    const record = activePointersRef.current.get(e.pointerId);
    if (!record || record.itemKey !== itemKey || record.confirmed || record.cancelledByMove) return;

    const dx = e.clientX - record.startX;
    const dy = e.clientY - record.startY;
    if (Math.hypot(dx, dy) > TOUCH_MOVE_CANCEL_PX) {
      record.cancelledByMove = true;
      if (record.confirmTimer) {
        clearTimeout(record.confirmTimer);
        record.confirmTimer = null;
      }
    }
  }, []);

  const handlePointerUp = useCallback((itemKey: K, e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') {
      activeMouseKeysRef.current.delete(itemKey);
      endRef.current(itemKey);
      return;
    }

    const record = activePointersRef.current.get(e.pointerId);
    activePointersRef.current.delete(e.pointerId);
    if (!record) return;

    if (record.confirmTimer) {
      clearTimeout(record.confirmTimer);
      record.confirmTimer = null;
    }

    if (record.cancelledByMove) {
      return;
    }

    if (record.confirmed) {
      endRef.current(record.itemKey);
      return;
    }

    // 轻点（未超过位移阈值且快速抬起）：立刻触发一次完整发声，260ms 后自动释放
    startRef.current(record.itemKey);
    const releaseTimer = setTimeout(() => {
      tapReleaseTimersRef.current.delete(releaseTimer);
      endRef.current(record.itemKey);
    }, TOUCH_TAP_RELEASE_MS);
    tapReleaseTimersRef.current.add(releaseTimer);
  }, []);

  const handlePointerLeave = useCallback((itemKey: K, e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') {
      if (activeMouseKeysRef.current.has(itemKey)) {
        activeMouseKeysRef.current.delete(itemKey);
        endRef.current(itemKey);
      }
      return;
    }
    const record = activePointersRef.current.get(e.pointerId);
    if (!record || record.itemKey !== itemKey) return;
    if (!record.confirmed) {
      if (record.confirmTimer) {
        clearTimeout(record.confirmTimer);
        record.confirmTimer = null;
      }
      activePointersRef.current.delete(e.pointerId);
    }
  }, []);

  const handlePointerCancel = useCallback((itemKey: K, e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'touch') {
      if (activeMouseKeysRef.current.has(itemKey)) {
        activeMouseKeysRef.current.delete(itemKey);
        endRef.current(itemKey);
      }
      return;
    }

    const record = activePointersRef.current.get(e.pointerId);
    activePointersRef.current.delete(e.pointerId);
    if (!record) return;

    if (record.confirmTimer) {
      clearTimeout(record.confirmTimer);
      record.confirmTimer = null;
    }
    if (record.confirmed) {
      endRef.current(record.itemKey);
    }
  }, []);

  return {
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerLeave,
    handlePointerCancel,
  };
}
