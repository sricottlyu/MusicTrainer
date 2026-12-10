import './ear-trainer.css';

import React from 'react';
import type { MusicPluginDefinition } from '../../core/plugin-system';
import { EarTrainerPlugin } from './EarTrainerPlugin';

export const earTrainerPlugin: MusicPluginDefinition = {
  id: 'ear-trainer',
  name: '综合练耳 (单音 / 音程 / 和弦)',
  description: '支持钢琴与电吉他清音/过载/失真听辨，串联按钮、钢琴窗(+MIDI)、吉他指板与五线谱联觉',
  version: '0.1.0',
  render: ({ context }) => React.createElement(EarTrainerPlugin, { context }),
};
