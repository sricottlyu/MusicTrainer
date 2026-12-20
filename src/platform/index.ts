import { Capacitor } from '@capacitor/core';
import { createAndroidPlatformAdapter } from './android-platform';
import { createDesktopPlatformAdapter, type ElectronWindowBridge } from './desktop-platform';
import type { IPlatformAdapter } from './types';
import { createWebPlatformAdapter } from './web-platform';

export * from './types';

/**
 * 自动探测当前运行环境并创建对应的统一平台适配器
 * 探测优先级：Capacitor Android 原生壳 -> Electron Windows 桌面壳 -> Web 浏览器回退
 */
export function createPlatformAdapter(): IPlatformAdapter {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    return createAndroidPlatformAdapter();
  }

  const bridge = (globalThis as unknown as { electronAPI?: ElectronWindowBridge }).electronAPI;
  if (bridge) {
    return createDesktopPlatformAdapter(bridge);
  }

  return createWebPlatformAdapter();
}
