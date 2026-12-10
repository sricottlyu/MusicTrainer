import React from 'react';
import type { MusicPluginDefinition, PluginContext } from '../core/plugin-system';

export interface StageHostProps {
  plugin: MusicPluginDefinition;
  context: PluginContext;
}

/**
 * 100% 开放的插件主舞台容器（不强制将画面切割为固定分区，完全交由插件自由组合积木）
 */
export const StageHost: React.FC<StageHostProps> = ({ plugin, context }) => {
  return <main className="mt-stage-host">{plugin.render({ context })}</main>;
};
