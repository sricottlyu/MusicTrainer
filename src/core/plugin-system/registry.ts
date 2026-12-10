import type { MusicPluginDefinition } from './types';

export interface PluginRegistry {
  register(plugin: MusicPluginDefinition): void;
  list(): MusicPluginDefinition[];
  getById(id: string): MusicPluginDefinition | undefined;
}

/**
 * 创建轻量级插件注册中心（新增练习插件仅需在此注册一行即可接入整个宿主系统）
 */
export function createPluginRegistry(
  initialPlugins: readonly MusicPluginDefinition[] = []
): PluginRegistry {
  const plugins = new Map<string, MusicPluginDefinition>();
  for (const p of initialPlugins) {
    plugins.set(p.id, p);
  }

  return {
    register(plugin: MusicPluginDefinition): void {
      plugins.set(plugin.id, plugin);
    },
    list(): MusicPluginDefinition[] {
      return [...plugins.values()];
    },
    getById(id: string): MusicPluginDefinition | undefined {
      return plugins.get(id);
    },
  };
}
