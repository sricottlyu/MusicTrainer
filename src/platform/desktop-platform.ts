import type { CustomSoundpackExternalItem } from '../core/audio-engine';
import { createBridgeStorageAdapter } from '../core/stats-adaptive';
import type { IPlatformAdapter } from './types';

export interface ElectronWindowBridge {
  readStorageJson: (namespace: string, key: string) => Promise<unknown>;
  writeStorageJson: (namespace: string, key: string, value: unknown) => Promise<void>;
  scanCustomSoundpacks: () => Promise<CustomSoundpackExternalItem[]>;
  readCustomSampleBuffer: (packDirName: string, fileName: string) => Promise<ArrayBuffer>;
}

/**
 * Windows / 桌面 Electron 平台适配器
 */
export function createDesktopPlatformAdapter(bridge: ElectronWindowBridge): IPlatformAdapter {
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
      platformType: 'desktop',
      isTouchPrimary: false,
      supportsKeyboardShortcuts: true,
      supportsVirtualKeyboardPiano: true,
      supportsCustomSoundpacks: true,
      supportsHaptics: false,
    },
    storage: createBridgeStorageAdapter(bridge),
    customSoundpackProvider: {
      scanCustomSoundpacks: () => bridge.scanCustomSoundpacks(),
      readCustomSampleBuffer: (dir, file) => bridge.readCustomSampleBuffer(dir, file),
    },

    async init(): Promise<void> {
      // 桌面端窗口初始化由 Electron 主进程负责，此处无需额外原生调用
    },

    dispose(): void {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      visibilityListeners.clear();
    },

    triggerHaptic(): void {
      // 桌面端无触控震动反馈
    },

    onAppVisibilityChange(listener: (isActive: boolean) => void): () => void {
      visibilityListeners.add(listener);
      return () => visibilityListeners.delete(listener);
    },

    registerBackHandler(): () => void {
      // 桌面端无系统物理返回键，直接返回空注销函数
      return () => {};
    },
  };
}
