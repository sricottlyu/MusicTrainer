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

/** 宿主外壳向每个独立插件注入的标准底座服务上下文 */
export interface PluginContext {
  audio: IAudioEngine;
  metronome: IMetronomeEngine;
  input: IInputService;
  storage: IStorageAdapter;
  stats: IStatsService;
  activeInstrument: InstrumentId;
}

/** 练习插件标准注册契约 */
export interface MusicPluginDefinition {
  id: string;
  name: string;
  description: string;
  version?: string;
  render: (props: { context: PluginContext }) => React.ReactElement;
}
