import type { AudioContextLike } from './types';

/** 共享 Web Audio 上下文提供器（避免音频引擎与节拍器在移动端开启两条独立硬件音频流） */
export interface SharedAudioContextProvider {
  getContext(): AudioContextLike;
  unlock(): Promise<void>;
  dispose(): Promise<void>;
}

/**
 * 创建懒加载的单例 AudioContext 提供器
 */
export function createSharedAudioContextProvider(
  factory?: () => AudioContextLike
): SharedAudioContextProvider {
  let ctx: AudioContextLike | null = null;

  function createNativeContext(): AudioContextLike {
    const AudioCtx =
      globalThis.AudioContext ||
      (globalThis as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    try {
      return new AudioCtx({ latencyHint: 'interactive' }) as unknown as AudioContextLike;
    } catch {
      return new AudioCtx() as unknown as AudioContextLike;
    }
  }

  function getContext(): AudioContextLike {
    if (!ctx) {
      ctx = factory ? factory() : createNativeContext();
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  async function unlock(): Promise<void> {
    if (!ctx) {
      ctx = factory ? factory() : createNativeContext();
    }
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // 部分浏览器在非用户手势下会暂时拒绝恢复，等待下次手势触发重试
      }
    }
  }

  async function dispose(): Promise<void> {
    if (!ctx) return;
    const target = ctx;
    ctx = null;
    if (typeof target.close === 'function') {
      try {
        await target.close();
      } catch {
        // 忽略已关闭上下文
      }
    }
  }

  return {
    getContext,
    unlock,
    dispose,
  };
}
