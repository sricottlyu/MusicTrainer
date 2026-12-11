import React, { useEffect, useState } from 'react';
import type {
  IAudioEngine,
  IMetronomeEngine,
  InstrumentId,
  InstrumentOption,
} from '../core/audio-engine';
import type { IInputService, MidiDeviceInfo } from '../core/input-service';
import type { MusicPluginDefinition } from '../core/plugin-system';
import type { IStatsService, PluginSessionSummary } from '../core/stats-adaptive';

export interface TopBarProps {
  plugins: readonly MusicPluginDefinition[];
  activePluginId: string;
  onSelectPlugin: (id: string) => void;
  activeInstrument: InstrumentId;
  onSelectInstrument: (id: InstrumentId) => void;
  audio: IAudioEngine;
  metronome: IMetronomeEngine;
  input: IInputService;
  stats: IStatsService;
}

/**
 * 宿主全局窄顶栏：仅负责插件切换、全局音色即时切换、节拍器胶囊与 MIDI/战绩简报
 * 绝不干涉下方开放主舞台的内部排版
 */
export const TopBar: React.FC<TopBarProps> = ({
  plugins,
  activePluginId,
  onSelectPlugin,
  activeInstrument,
  onSelectInstrument,
  audio,
  metronome,
  input,
  stats,
}) => {
  const [instruments, setInstruments] = useState<InstrumentOption[]>([
    { id: 'piano', label: '三角钢琴', isBuiltin: true },
    { id: 'electric-clean', label: '电吉他·清音', isBuiltin: true },
    { id: 'electric-overdrive', label: '电吉他·过载', isBuiltin: true },
    { id: 'electric-distortion', label: '电吉他·失真', isBuiltin: true },
  ]);
  const [metroRunning, setMetroRunning] = useState(metronome.isRunning);
  const [bpm, setBpm] = useState(metronome.bpm);
  const [pulseState, setPulseState] = useState<'off' | 'accent' | 'normal'>('off');
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>(() =>
    input.getConnectedMidiDevices()
  );
  const [kbdPianoOn, setKbdPianoOn] = useState(() => input.isPianoKeyboardMapEnabled());
  const [summary, setSummary] = useState<PluginSessionSummary>(() =>
    stats.getSessionSummary(activePluginId)
  );

  useEffect(() => {
    let cancelled = false;
    void audio.listInstruments().then((list) => {
      if (!cancelled && list.length > 0) setInstruments(list);
    });
    return () => {
      cancelled = true;
    };
  }, [audio]);

  useEffect(() => {
    return input.onMidiDevicesChange((devs) => setMidiDevices(devs));
  }, [input]);

  useEffect(() => {
    setSummary(stats.getSessionSummary(activePluginId));
    return stats.onStatsChange((changedId) => {
      if (changedId === activePluginId) {
        setSummary(stats.getSessionSummary(activePluginId));
      }
    });
  }, [stats, activePluginId]);

  useEffect(() => {
    let pulseTimer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = metronome.onTick((tick) => {
      if (pulseTimer) clearTimeout(pulseTimer);
      setPulseState(tick.isAccent ? 'accent' : 'normal');
      pulseTimer = setTimeout(() => setPulseState('off'), 90);
    });
    return () => {
      unsubscribe();
      if (pulseTimer) clearTimeout(pulseTimer);
    };
  }, [metronome]);

  const toggleMetronome = () => {
    if (metronome.isRunning) {
      metronome.stop();
      setMetroRunning(false);
      setPulseState('off');
    } else {
      metronome.start();
      setMetroRunning(true);
    }
  };

  const adjustBpm = (delta: number) => {
    const next = Math.min(240, Math.max(30, bpm + delta));
    metronome.setBpm(next);
    setBpm(metronome.bpm);
  };

  const toggleKeyboardPiano = () => {
    const next = !kbdPianoOn;
    input.setPianoKeyboardMapEnabled(next);
    setKbdPianoOn(next);
  };

  const accuracyPct =
    summary.totalAttempts > 0 ? `${Math.round(summary.accuracy * 100)}%` : '--';

  return (
    <header className="mt-topbar">
      <div className="mt-topbar-left">
        <span className="mt-brand-badge">MusicTrainer</span>
        <select
          aria-label="切换练习插件"
          className="mt-plugin-select"
          value={activePluginId}
          onChange={(e) => onSelectPlugin(e.target.value)}
        >
          {plugins.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-topbar-center">
        <span className="mt-topbar-section-label">全局音色</span>
        <div className="mt-inst-switcher">
          {instruments.map((inst) => (
            <button
              key={inst.id}
              type="button"
              data-testid={`global-inst-${inst.id}`}
              className={`mt-inst-btn ${activeInstrument === inst.id ? 'is-active' : ''}`}
              onClick={() => onSelectInstrument(inst.id)}
            >
              {inst.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-topbar-right">
        <div className="mt-metro-capsule">
          <button
            type="button"
            className={`mt-metro-toggle ${metroRunning ? 'is-running' : ''}`}
            onClick={toggleMetronome}
          >
            <span className={`mt-metro-led pulse-${pulseState}`} />
            节拍器
          </button>
          <button type="button" className="mt-bpm-step" onClick={() => adjustBpm(-5)}>
            -
          </button>
          <span className="mt-bpm-readout">{bpm} BPM</span>
          <button type="button" className="mt-bpm-step" onClick={() => adjustBpm(5)}>
            +
          </button>
        </div>

        <button
          type="button"
          className={`mt-kbd-toggle ${kbdPianoOn ? 'is-on' : ''}`}
          title="开启后可用电脑键盘 A W S E D F T G Y H U J K 直接弹奏音符"
          onClick={toggleKeyboardPiano}
        >
          键盘琴键:{kbdPianoOn ? '开' : '关'}
        </button>

        <div
          className={`mt-midi-badge ${midiDevices.length > 0 ? 'is-connected' : ''}`}
          title={
            midiDevices.length > 0
              ? `已连接 MIDI 设备: ${midiDevices.map((d) => d.name).join(', ')}`
              : '未检测到外接 MIDI 键盘（插上电钢琴自动连接）'
          }
        >
          <span className="mt-midi-dot" />
          {midiDevices.length > 0 ? `MIDI: ${midiDevices[0].name}` : 'MIDI: 未连接'}
        </div>

        <div className="mt-stats-capsule">
          <span>连对 <strong>{summary.currentStreak}</strong></span>
          <span className="mt-stats-divider">|</span>
          <span>正确率 <strong>{accuracyPct}</strong></span>
        </div>
      </div>
    </header>
  );
};
