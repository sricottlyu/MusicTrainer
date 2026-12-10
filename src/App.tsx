import './shell/shell.css';

import React, { useEffect, useMemo, useState } from 'react';
import type { InstrumentId } from './core/audio-engine';
import { createPluginRegistry, type MusicPluginDefinition, type PluginContext } from './core/plugin-system';
import { earTrainerPlugin } from './plugins/ear-trainer';
import { createDefaultHostServices, type HostServices } from './shell/bootstrap';
import { StageHost } from './shell/StageHost';
import { TopBar } from './shell/TopBar';

export interface AppProps {
  services?: HostServices;
  plugins?: readonly MusicPluginDefinition[];
}

export const App: React.FC<AppProps> = ({ services, plugins }) => {
  const hostServices = useMemo(() => services ?? createDefaultHostServices(), [services]);
  const registry = useMemo(
    () => createPluginRegistry(plugins ?? [earTrainerPlugin]),
    [plugins]
  );

  const allPlugins = useMemo(() => registry.list(), [registry]);
  const [activePluginId, setActivePluginId] = useState<string>(
    () => allPlugins[0]?.id ?? 'ear-trainer'
  );
  const [activeInstrument, setActiveInstrument] = useState<InstrumentId>(
    () => hostServices.audio.currentInstrument
  );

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
  };

  const activePlugin = registry.getById(activePluginId) ?? allPlugins[0];

  const pluginContext: PluginContext = useMemo(
    () => ({
      audio: hostServices.audio,
      metronome: hostServices.metronome,
      input: hostServices.input,
      storage: hostServices.storage,
      stats: hostServices.stats,
      activeInstrument,
    }),
    [hostServices, activeInstrument]
  );

  return (
    <div className="mt-app-shell" data-testid="app-shell">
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
      />
      <StageHost plugin={activePlugin} context={pluginContext} />
    </div>
  );
};
