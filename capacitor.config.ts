import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.sricottlyu.musictrainer',
  appName: 'MusicTrainer',
  webDir: 'dist',
  android: {
    backgroundColor: '#0b1120',
    allowMixedContent: false,
  },
};

export default config;
