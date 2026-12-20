import './shell/shell.css';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InstrumentId } from './core/audio-engine';
import {
  createPluginRegistry,
  DEFAULT_DESKTOP_CAPABILITIES,
  type HapticFeedbackKind,
  type MusicPluginDefinition,
  type PlatformCapabilities,
  type PluginContext,
} from './core/plugin-system';
import { earTrainerPlugin } from './plugins/ear-trainer';
import { createDefaultHostServices, type HostServices } from './shell/bootstrap';
import { StageHost } from './shell/StageHost';
import { TopBar } from './shell/TopBar';

export interface AppProps {
  services?: HostServices;
  plugins?: readonly MusicPluginDefinition[];
  /** 仅供测试或预览显式覆写平台能力摘要 */
  platformCapabilities?: PlatformCapabilities;
}

export const App: React.FC<AppProps> = ({ services, plugins, platformCapabilities }) => {
  const ownsServices = !services;
  const hostServices = useMemo(() => services ?? createDefaultHostServices(), [services]);
  const hostServicesRef = useRef(hostServices);
  hostServicesRef.current = hostServices;

  const registry = useMemo(
    () => createPluginRegistry(plugins ?? [earTrainerPlugin]),
    [plugins]
  );

  const capabilities: PlatformCapabilities = useMemo(
    () =>
      platformCapabilities ??
      hostServices.platform?.capabilities ??
      DEFAULT_DESKTOP_CAPABILITIES,
    [platformCapabilities, hostServices.platform]
  );

  const allPlugins = useMemo(() => registry.list(), [registry]);
  const [activePluginId, setActivePluginId] = useState<string>(
    () => allPlugins[0]?.id ?? 'ear-trainer'
  );
  const [activeInstrument, setActiveInstrument] = useState<InstrumentId>(
    () => hostServices.audio.currentInstrument
  );

  // 初始化平台原生外壳与输入总线（全局仅执行一次）
  useEffect(() => {
    void hostServices.platform?.init();
    void hostServices.input.init();

    // 切后台时自动停止当前音频与节拍器，避免手机锁屏或切出应用继续发声
    const offVisibility = hostServices.platform?.onAppVisibilityChange((isActive) => {
      if (!isActive) {
        hostServices.audio.stopAll();
        if (hostServices.metronome.isRunning) {
          hostServices.metronome.stop();
        }
      }
    });

    // 首次用户交互时解锁 AudioContext，确保移动端 WebView 无静音阻塞
    const unlockOnce = () => {
      void hostServices.audio.unlock?.();
    };
    window.addEventListener('pointerdown', unlockOnce, { capture: true, once: true });
    window.addEventListener('touchstart', unlockOnce, { capture: true, once: true });

    return () => {
      offVisibility?.();
      window.removeEventListener('pointerdown', unlockOnce, { capture: true });
      window.removeEventListener('touchstart', unlockOnce, { capture: true });
      if (ownsServices) {
        hostServicesRef.current.dispose?.();
      }
    };
  }, [hostServices, ownsServices]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const savedInst = await hostServices.storage.readJson<InstrumentId>('shell', 'instrument');
      if (!cancelled && savedInst) {
        setActiveInstrument(savedInst);
        await hostServices.audio.setInstrument(savedInst);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hostServices]);

  const handleSelectInstrument = (instId: InstrumentId) => {
    setActiveInstrument(instId);
    void hostServices.audio.setInstrument(instId);
    void hostServices.storage.writeJson('shell', 'instrument', instId);
    hostServices.platform?.triggerHaptic('tap');
  };

  const triggerHaptic = useCallback(
    (kind: HapticFeedbackKind) => {
      hostServices.platform?.triggerHaptic(kind);
    },
    [hostServices.platform]
  );

  const registerBackHandler = useCallback(
    (handler: () => boolean) => {
      if (!hostServices.platform) return () => {};
      return hostServices.platform.registerBackHandler(handler);
    },
    [hostServices.platform]
  );

  const activePlugin = registry.getById(activePluginId) ?? allPlugins[0];

  const pluginContext: PluginContext = useMemo(
    () => ({
      audio: hostServices.audio,
      metronome: hostServices.metronome,
      input: hostServices.input,
      storage: hostServices.storage,
      stats: hostServices.stats,
      activeInstrument,
      platform: capabilities,
      triggerHaptic,
      registerBackHandler,
    }),
    [hostServices, activeInstrument, capabilities, triggerHaptic, registerBackHandler]
  );

  return (
    <div
      className={`mt-app-shell ${capabilities.isTouchPrimary ? 'is-touch-platform' : ''}`.trim()}
      data-platform={capabilities.platformType}
      data-testid="app-shell"
    >
      <TopBar
        plugins={allPlugins}
        activePluginId={activePlugin.id}
        onSelectPlugin={(id) => {
          hostServices.audio.stopAll();
          setActivePluginId(id);
        }}
        activeInstrument={activeInstrument}
        onSelectInstrument={handleSelectInstrument}
        audio={hostServices.audio}
        metronome={hostServices.metronome}
        input={hostServices.input}
        stats={hostServices.stats}
        capabilities={capabilities}
        registerBackHandler={registerBackHandler}
      />
      <StageHost plugin={activePlugin} context={pluginContext} />
    </div>
  );
};
