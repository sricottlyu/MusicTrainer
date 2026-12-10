import type { IStorageAdapter } from './types';

export interface ExternalJsonBridge {
  readStorageJson: (namespace: string, key: string) => Promise<unknown>;
  writeStorageJson: (namespace: string, key: string, value: unknown) => Promise<void>;
}

/**
 * 内存存储适配器（用于单元测试或无持久化临时沙盒）
 */
export function createMemoryStorageAdapter(): IStorageAdapter {
  const store = new Map<string, string>();
  return {
    async readJson<T>(namespace: string, key: string): Promise<T | null> {
      const raw = store.get(`${namespace}::${key}`);
      return raw === undefined ? null : (JSON.parse(raw) as T);
    },
    async writeJson<T>(namespace: string, key: string, value: T): Promise<void> {
      store.set(`${namespace}::${key}`, JSON.stringify(value));
    },
  };
}

/**
 * 浏览器 LocalStorage 存储适配器（开发态网页预览或无桌面桥接时的回退实现）
 */
export function createLocalStorageAdapter(prefix = 'music_trainer'): IStorageAdapter {
  return {
    async readJson<T>(namespace: string, key: string): Promise<T | null> {
      try {
        const raw = globalThis.localStorage?.getItem(`${prefix}:${namespace}:${key}`);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        return null;
      }
    },
    async writeJson<T>(namespace: string, key: string, value: T): Promise<void> {
      try {
        globalThis.localStorage?.setItem(`${prefix}:${namespace}:${key}`, JSON.stringify(value));
      } catch {
        // 忽略无痕模式配额异常
      }
    },
  };
}

/**
 * 外部桥接存储适配器（由宿主外壳注入 Electron IPC 桥或 Capacitor 原生文件桥）
 */
export function createBridgeStorageAdapter(bridge: ExternalJsonBridge): IStorageAdapter {
  return {
    async readJson<T>(namespace: string, key: string): Promise<T | null> {
      const result = await bridge.readStorageJson(namespace, key);
      return (result as T | null) ?? null;
    },
    async writeJson<T>(namespace: string, key: string, value: T): Promise<void> {
      await bridge.writeStorageJson(namespace, key, value);
    },
  };
}
