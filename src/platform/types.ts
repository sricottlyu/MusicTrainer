import type { CustomSoundpackProvider } from '../core/audio-engine';
import type { HapticFeedbackKind, PlatformCapabilities } from '../core/plugin-system';
import type { IStorageAdapter } from '../core/stats-adaptive';

/** 统一平台适配层接口：彻底隔离 Electron 桌面、Android Capacitor 与 Web 浏览器差异 */
export interface IPlatformAdapter {
  readonly capabilities: PlatformCapabilities;
  readonly storage: IStorageAdapter;
  readonly customSoundpackProvider?: CustomSoundpackProvider;
  init(): Promise<void>;
  dispose(): void;
  triggerHaptic(kind: HapticFeedbackKind): void;
  onAppVisibilityChange(listener: (isActive: boolean) => void): () => void;
  registerBackHandler(handler: () => boolean): () => void;
}
