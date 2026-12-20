import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { IStorageAdapter } from '../stats-adaptive';

export interface UseStreamingSettingsOptions<TNext extends object, TImm extends object> {
  pluginId: string;
  storage: IStorageAdapter;
  defaultNext: TNext;
  defaultImmediate: TImm;
  areNextEqual: (a: TNext, b: TNext) => boolean;
  /** 可选：冷启动持久化还原完成前若需要额外异步准备（如 hydrate 弱项统计） */
  beforeHydrate?: () => Promise<void>;
  /** 冷启动成功还原出非默认 nextSettings 时回调，方便插件直接刷新首题且不残留“下一题生效”横幅 */
  onColdStartNextHydrated?: (hydratedNext: TNext, hydratedImm: TImm) => void;
  /** 判断当前是否仍处于允许直接套用冷启动配置的初始未作答状态 */
  canApplyColdStartNext?: () => boolean;
}

/**
 * 通用“流式双缓冲配置”Hook
 * - 立即生效参数 (immediate)：修改即刻更新并自动保存
 * - 顺延参数 (next)：修改后写入 pending 缓冲区并自动保存，调用 commitPending() 时切入下一题生效
 */
export function useStreamingSettings<TNext extends object, TImm extends object>({
  pluginId,
  storage,
  defaultNext,
  defaultImmediate,
  areNextEqual,
  beforeHydrate,
  onColdStartNextHydrated,
  canApplyColdStartNext,
}: UseStreamingSettingsOptions<TNext, TImm>) {
  const [activeNext, setActiveNext] = useState<TNext>(defaultNext);
  const [pendingNext, setPendingNext] = useState<TNext>(defaultNext);
  const [immediate, setImmediate] = useState<TImm>(defaultImmediate);

  const activeNextRef = useRef<TNext>(activeNext);
  const pendingNextRef = useRef<TNext>(pendingNext);
  const immediateRef = useRef<TImm>(immediate);
  const areNextEqualRef = useRef(areNextEqual);
  const beforeHydrateRef = useRef(beforeHydrate);
  const onColdStartRef = useRef(onColdStartNextHydrated);
  const canApplyColdStartRef = useRef(canApplyColdStartNext);

  activeNextRef.current = activeNext;
  pendingNextRef.current = pendingNext;
  immediateRef.current = immediate;
  areNextEqualRef.current = areNextEqual;
  beforeHydrateRef.current = beforeHydrate;
  onColdStartRef.current = onColdStartNextHydrated;
  canApplyColdStartRef.current = canApplyColdStartNext;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (beforeHydrateRef.current) {
        await beforeHydrateRef.current();
      }
      const [savedNext, savedImm] = await Promise.all([
        storage.readJson<Partial<TNext>>(pluginId, 'nextSettings'),
        storage.readJson<Partial<TImm>>(pluginId, 'immediateSettings'),
      ]);
      if (cancelled) return;

      let effectiveImm = immediateRef.current;
      if (savedImm) {
        effectiveImm = { ...defaultImmediate, ...savedImm };
        immediateRef.current = effectiveImm;
        setImmediate(effectiveImm);
      }

      if (savedNext) {
        const mergedNext = { ...defaultNext, ...savedNext };
        pendingNextRef.current = mergedNext;
        setPendingNext(mergedNext);

        const canApplyNow = canApplyColdStartRef.current ? canApplyColdStartRef.current() : true;
        if (canApplyNow && !areNextEqualRef.current(mergedNext, defaultNext)) {
          activeNextRef.current = mergedNext;
          setActiveNext(mergedNext);
          onColdStartRef.current?.(mergedNext, effectiveImm);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pluginId, storage, defaultNext, defaultImmediate]);

  const updateNext = useCallback(
    (patch: Partial<TNext>) => {
      setPendingNext((prev) => {
        const next = { ...prev, ...patch };
        pendingNextRef.current = next;
        void storage.writeJson(pluginId, 'nextSettings', next);
        return next;
      });
    },
    [pluginId, storage]
  );

  const updateImmediate = useCallback(
    (patch: Partial<TImm>) => {
      setImmediate((prev) => {
        const next = { ...prev, ...patch };
        immediateRef.current = next;
        void storage.writeJson(pluginId, 'immediateSettings', next);
        return next;
      });
    },
    [pluginId, storage]
  );

  const commitPending = useCallback((): TNext => {
    const applied = pendingNextRef.current;
    activeNextRef.current = applied;
    setActiveNext(applied);
    return applied;
  }, []);

  const hasPendingChanges = useMemo(
    () => !areNextEqual(activeNext, pendingNext),
    [activeNext, pendingNext, areNextEqual]
  );

  return {
    activeNext,
    pendingNext,
    immediate,
    hasPendingChanges,
    activeNextRef,
    pendingNextRef,
    immediateRef,
    updateNext,
    updateImmediate,
    commitPending,
  };
}
