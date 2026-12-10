import {
  createAudioEngine,
  createMetronomeEngine,
  type CustomSoundpackExternalItem,
  type IAudioEngine,
  type IMetronomeEngine,
} from '../core/audio-engine';
import { createInputService, type IInputService } from '../core/input-service';
import {
  createBridgeStorageAdapter,
  createLocalStorageAdapter,
  createStatsService,
  type IStatsService,
  type IStorageAdapter,
} from '../core/stats-adaptive';

interface ElectronWindowBridge {
  readStorageJson: (namespace: string, key: string) => Promise<unknown>;
  writeStorageJson: (namespace: string, key: string, value: unknown) => Promise<void>;
  scanCustomSoundpacks: () => Promise<CustomSoundpackExternalItem[]>;
  readCustomSampleBuffer: (packDirName: string, fileName: string) => Promise<ArrayBuffer>;
}

export interface HostServices {
  audio: IAudioEngine;
  metronome: IMetronomeEngine;
  input: IInputService;
  storage: IStorageAdapter;
  stats: IStatsService;
}

/**
 * 在宿主层装配底座服务：若处于 Electron 桌面环境则挂载本地文件 IPC 桥，否则自动降级至浏览器存储
 */
export function createDefaultHostServices(): HostServices {
  const bridge = (
    globalThis as unknown as { electronAPI?: ElectronWindowBridge }
  ).electronAPI;

  const storage: IStorageAdapter = bridge
    ? createBridgeStorageAdapter(bridge)
    : createLocalStorageAdapter();

  const audio = createAudioEngine({
    customSoundpackProvider: bridge
      ? {
          scanCustomSoundpacks: () => bridge.scanCustomSoundpacks(),
          readCustomSampleBuffer: (dir, file) => bridge.readCustomSampleBuffer(dir, file),
        }
      : undefined,
  });

  const metronome = createMetronomeEngine();
  const input = createInputService();
  const stats = createStatsService(storage);

  return { audio, metronome, input, storage, stats };
}
