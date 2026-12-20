import type React from 'react';
import type { IAudioEngine, IMetronomeEngine, InstrumentId } from '../audio-engine';
import type { IInputService } from '../input-service';
import type { IStatsService, IStorageAdapter } from '../stats-adaptive';

/** 参数生效时机分类元数据 */
export type SettingEffectTiming = 'immediate' | 'next-question';

export interface PluginSettingDescriptor {
  key: string;
  label: string;
  timing: SettingEffectTiming;
}

/** 运行平台形态标识 */
export type PlatformType = 'desktop' | 'android' | 'web';

/** 轻触震动反馈语义类别 */
export type HapticFeedbackKind = 'tap' | 'success' | 'error';

/** 平台能力摘要（纯数据对象，不携带任何平台 SDK 实现） */
export interface PlatformCapabilities {
  platformType: PlatformType;
  isTouchPrimary: boolean;
  supportsKeyboardShortcuts: boolean;
  supportsVirtualKeyboardPiano: boolean;
  supportsCustomSoundpacks: boolean;
  supportsHaptics: boolean;
}

/** 默认桌面端能力摘要（供回退与桌面测试复用） */
export const DEFAULT_DESKTOP_CAPABILITIES: PlatformCapabilities = {
  platformType: 'desktop',
  isTouchPrimary: false,
  supportsKeyboardShortcuts: true,
  supportsVirtualKeyboardPiano: true,
  supportsCustomSoundpacks: true,
  supportsHaptics: false,
};

/** 宿主外壳向每个独立插件注入的标准底座服务上下文 */
export interface PluginContext {
  audio: IAudioEngine;
  metronome: IMetronomeEngine;
  input: IInputService;
  storage: IStorageAdapter;
  stats: IStatsService;
  activeInstrument: InstrumentId;
  platform: PlatformCapabilities;
  triggerHaptic: (kind: HapticFeedbackKind) => void;
  registerBackHandler: (handler: () => boolean) => () => void;
}

/** 练习插件标准注册契约 */
export interface MusicPluginDefinition {
  id: string;
  name: string;
  description: string;
  version?: string;
  render: (props: { context: PluginContext }) => React.ReactElement;
}
