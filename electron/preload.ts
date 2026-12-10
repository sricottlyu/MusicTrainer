import { contextBridge, ipcRenderer } from 'electron';

export interface CustomSoundpackScanItem {
  id: string;
  label: string;
  packDirName: string;
  samples: Record<string, string>;
}

export interface ElectronBridgeAPI {
  readStorageJson: (namespace: string, key: string) => Promise<unknown>;
  writeStorageJson: (namespace: string, key: string, value: unknown) => Promise<void>;
  scanCustomSoundpacks: () => Promise<CustomSoundpackScanItem[]>;
  readCustomSampleBuffer: (packDirName: string, fileName: string) => Promise<ArrayBuffer>;
}

// 仅暴露最小化的安全桥接方法，不向渲染层泄露完整 ipcRenderer 或 Node fs
const electronAPI: ElectronBridgeAPI = {
  readStorageJson: (namespace, key) => ipcRenderer.invoke('storage:readJson', namespace, key),
  writeStorageJson: (namespace, key, value) => ipcRenderer.invoke('storage:writeJson', namespace, key, value),
  scanCustomSoundpacks: () => ipcRenderer.invoke('soundpacks:scanCustom'),
  readCustomSampleBuffer: (packDirName, fileName) =>
    ipcRenderer.invoke('soundpacks:readSampleBuffer', packDirName, fileName),
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
