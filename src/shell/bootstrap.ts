import {
  createAudioEngine,
  createMetronomeEngine,
  createSharedAudioContextProvider,
  type IAudioEngine,
  type IMetronomeEngine,
} from '../core/audio-engine';
import { createInputService, type IInputService } from '../core/input-service';
import { createStatsService, type IStatsService, type IStorageAdapter } from '../core/stats-adaptive';
import { createPlatformAdapter, type IPlatformAdapter } from '../platform';

export interface HostServices {
  audio: IAudioEngine;
  metronome: IMetronomeEngine;
  input: IInputService;
  storage: IStorageAdapter;
  stats: IStatsService;
  platform?: IPlatformAdapter;
  dispose?: () => void;
}

/**
 * 在宿主层统一装配底座服务与平台适配器
 * - 共享单一 AudioContextProvider 供音频引擎与节拍器复用（移动端节省硬件音频流并避免半解锁静音）
 * - Android 端不挂载电脑键盘监听器，也不扫描桌面自定义音源目录
 */
export function createDefaultHostServices(platformOverride?: IPlatformAdapter): HostServices {
  const platform = platformOverride ?? createPlatformAdapter();
  const contextProvider = createSharedAudioContextProvider();

  const audio = createAudioEngine({
    contextProvider,
    customSoundpackProvider: platform.capabilities.supportsCustomSoundpacks
      ? platform.customSoundpackProvider
      : undefined,
  });

  const metronome = createMetronomeEngine({ contextProvider });

  const enableKeyboard =
    platform.capabilities.supportsKeyboardShortcuts ||
    platform.capabilities.supportsVirtualKeyboardPiano;
  const input = createInputService({ enableKeyboard });
  const stats = createStatsService(platform.storage);

  return {
    audio,
    metronome,
    input,
    storage: platform.storage,
    stats,
    platform,
    dispose() {
      input.dispose();
      metronome.dispose();
      void audio.dispose();
      void contextProvider.dispose();
      platform.dispose();
    },
  };
}
