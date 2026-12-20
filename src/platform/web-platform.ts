import { createLocalStorageAdapter } from '../core/stats-adaptive';
import type { IPlatformAdapter } from './types';

function detectTouchPrimary(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(pointer: coarse)').matches;
  }
  return false;
}

/**
 * 纯 Web 浏览器环境回退适配器（方便开发预览与浏览器调试）
 */
export function createWebPlatformAdapter(): IPlatformAdapter {
  const isTouchPrimary = detectTouchPrimary();
  const visibilityListeners = new Set<(isActive: boolean) => void>();

  const handleVisibilityChange = () => {
    const isActive = typeof document !== 'undefined' ? !document.hidden : true;
    for (const listener of visibilityListeners) {
      listener(isActive);
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    capabilities: {
      platformType: 'web',
      isTouchPrimary,
      supportsKeyboardShortcuts: !isTouchPrimary,
      supportsVirtualKeyboardPiano: !isTouchPrimary,
      supportsCustomSoundpacks: false,
      supportsHaptics: false,
    },
    storage: createLocalStorageAdapter(),

    async init(): Promise<void> {},

    dispose(): void {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      visibilityListeners.clear();
    },

    triggerHaptic(): void {},

    onAppVisibilityChange(listener: (isActive: boolean) => void): () => void {
      visibilityListeners.add(listener);
      return () => visibilityListeners.delete(listener);
    },

    registerBackHandler(): () => void {
      return () => {};
    },
  };
}
