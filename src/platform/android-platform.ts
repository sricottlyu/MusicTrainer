import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { HapticFeedbackKind } from '../core/plugin-system';
import type { IStorageAdapter } from '../core/stats-adaptive';
import type { IPlatformAdapter } from './types';

function createCapacitorPreferencesAdapter(prefix = 'mt'): IStorageAdapter {
  return {
    async readJson<T>(namespace: string, key: string): Promise<T | null> {
      try {
        const { value } = await Preferences.get({ key: `${prefix}:${namespace}:${key}` });
        return value ? (JSON.parse(value) as T) : null;
      } catch {
        return null;
      }
    },
    async writeJson<T>(namespace: string, key: string, value: T): Promise<void> {
      try {
        await Preferences.set({
          key: `${prefix}:${namespace}:${key}`,
          value: JSON.stringify(value),
        });
      } catch {
        // 忽略原生偏好存储异常
      }
    },
  };
}

/**
 * Android Capacitor 7 平台适配器
 * - 关闭桌面键盘监听与虚拟琴键逻辑（零冗余监听）
 * - 关闭手机端自定义音源扫描入口，专注内置四档真实采样音色
 * - 接入深色状态栏、切后台静音通知、返回键栈式拦截与轻触震动反馈
 */
export function createAndroidPlatformAdapter(): IPlatformAdapter {
  const visibilityListeners = new Set<(isActive: boolean) => void>();
  const backHandlers: Array<() => boolean> = [];
  const removeFns: Array<() => void> = [];
  let initialized = false;

  return {
    capabilities: {
      platformType: 'android',
      isTouchPrimary: true,
      supportsKeyboardShortcuts: false,
      supportsVirtualKeyboardPiano: false,
      supportsCustomSoundpacks: false,
      supportsHaptics: true,
    },
    storage: createCapacitorPreferencesAdapter('mt'),

    async init(): Promise<void> {
      if (initialized) return;
      initialized = true;

      try {
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: '#0b1120' });
      } catch {
        // 忽略不支持状态栏 API 的环境
      }

      try {
        const stateHandle = await CapApp.addListener('appStateChange', ({ isActive }) => {
          for (const listener of visibilityListeners) {
            listener(isActive);
          }
        });
        removeFns.push(() => {
          void stateHandle.remove();
        });
      } catch {
        // 忽略监听器注册失败
      }

      try {
        const backHandle = await CapApp.addListener('backButton', () => {
          // 从栈顶依次询问拦截器：若展开着抽屉或节拍器面板，则先收起而非退出应用
          for (let i = backHandlers.length - 1; i >= 0; i--) {
            if (backHandlers[i]()) {
              return;
            }
          }
          void CapApp.minimizeApp();
        });
        removeFns.push(() => {
          void backHandle.remove();
        });
      } catch {
        // 忽略返回键注册失败
      }
    },

    dispose(): void {
      for (const remove of removeFns) {
        remove();
      }
      removeFns.length = 0;
      visibilityListeners.clear();
      backHandlers.length = 0;
      initialized = false;
    },

    triggerHaptic(kind: HapticFeedbackKind): void {
      if (kind === 'tap') {
        void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
      } else if (kind === 'success') {
        void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
      } else {
        void Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
      }
    },

    onAppVisibilityChange(listener: (isActive: boolean) => void): () => void {
      visibilityListeners.add(listener);
      return () => visibilityListeners.delete(listener);
    },

    registerBackHandler(handler: () => boolean): () => void {
      backHandlers.push(handler);
      return () => {
        const idx = backHandlers.indexOf(handler);
        if (idx !== -1) {
          backHandlers.splice(idx, 1);
        }
      };
    },
  };
}
