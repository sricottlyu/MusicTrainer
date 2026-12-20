import React, { useEffect, useState } from 'react';
import {
  BUILTIN_INSTRUMENTS,
  type IAudioEngine,
  type IMetronomeEngine,
  type InstrumentId,
  type InstrumentOption,
} from '../core/audio-engine';
import type { IInputService, MidiDeviceInfo } from '../core/input-service';
import type { MusicPluginDefinition, PlatformCapabilities } from '../core/plugin-system';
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
  capabilities: PlatformCapabilities;
  registerBackHandler?: (handler: () => boolean) => () => void;
}

const TIME_SIGNATURES: ReadonlyArray<{ label: string; beats: number; unit: 4 | 8 }> = [
  { label: '4/4', beats: 4, unit: 4 },
  { label: '3/4', beats: 3, unit: 4 },
  { label: '6/8', beats: 6, unit: 8 },
];

function useIsCompactViewport(isTouchPrimary: boolean): boolean {
  const [compact, setCompact] = useState(() => {
    if (isTouchPrimary) return true;
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    if (isTouchPrimary) {
      setCompact(true);
      return;
    }
    const check = () => setCompact(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [isTouchPrimary]);

  return compact;
}

/**
 * 宿主全局响应式顶栏：
 * - 桌面端：单行精致窄顶栏（插件切换、全局音色、节拍器胶囊、键盘琴键开关、MIDI 灯、连对/正确率）
 * - Android / 窄屏端：隐藏无用的键盘琴键开关与未连接 MIDI 占位，节拍器收纳为悬浮弹出面板，并适配返回键关闭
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
  capabilities,
  registerBackHandler,
}) => {
  const isCompact = useIsCompactViewport(capabilities.isTouchPrimary);
  const [instruments, setInstruments] = useState<InstrumentOption[]>([...BUILTIN_INSTRUMENTS]);
  const [metroRunning, setMetroRunning] = useState(metronome.isRunning);
  const [bpm, setBpm] = useState(metronome.bpm);
  const [beatsPerBar, setBeatsPerBar] = useState(metronome.beatsPerBar);
  const [beatUnit, setBeatUnit] = useState<4 | 8>(4);
  const [metroPopoverOpen, setMetroPopoverOpen] = useState(false);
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

  // Android 返回键优先收起节拍器弹出面板
  useEffect(() => {
    if (!metroPopoverOpen || !registerBackHandler) return;
    return registerBackHandler(() => {
      setMetroPopoverOpen(false);
      return true;
    });
  }, [metroPopoverOpen, registerBackHandler]);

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

  const selectTimeSignature = (beats: number, unit: 4 | 8) => {
    metronome.setTimeSignature(beats, unit);
    setBeatsPerBar(beats);
    setBeatUnit(unit);
  };

  const toggleKeyboardPiano = () => {
    const next = !kbdPianoOn;
    input.setPianoKeyboardMapEnabled(next);
    setKbdPianoOn(next);
  };

  const accuracyPct =
    summary.totalAttempts > 0 ? `${Math.round(summary.accuracy * 100)}%` : '--';

  const renderInstrumentSwitcher = () => (
    <div className="mt-inst-switcher" aria-label="全局音色">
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
  );

  // ==================== 移动端 / 触屏紧凑顶栏 ====================
  if (isCompact) {
    return (
      <header className="mt-topbar is-compact" data-testid="topbar-compact">
        <div className="mt-topbar-compact-row">
          <div className="mt-topbar-compact-left">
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

            {midiDevices.length > 0 && (
              <div
                className="mt-midi-badge is-connected"
                title={`已连接 MIDI 设备: ${midiDevices.map((d) => d.name).join(', ')}`}
              >
                <span className="mt-midi-dot" />
                MIDI
              </div>
            )}
          </div>

          <div className="mt-topbar-compact-right">
            <div className="mt-metro-popover-anchor">
              <button
                type="button"
                data-testid="mobile-metro-btn"
                className={`mt-mobile-metro-btn ${metroRunning ? 'is-running' : ''}`}
                onClick={() => setMetroPopoverOpen((open) => !open)}
              >
                <span className={`mt-metro-led pulse-${pulseState}`} />
                <span>{bpm}</span>
              </button>

              {metroPopoverOpen && (
                <>
                  <div
                    className="mt-popover-backdrop"
                    onClick={() => setMetroPopoverOpen(false)}
                  />
                  <div className="mt-metro-popover" data-testid="mobile-metro-popover">
                    <div className="mt-metro-popover-head">
                      <span>节拍器</span>
                      <button
                        type="button"
                        className={`mt-metro-main-toggle ${metroRunning ? 'is-running' : ''}`}
                        onClick={toggleMetronome}
                      >
                        {metroRunning ? '停止' : '启动'}
                      </button>
                    </div>
                    <div className="mt-metro-popover-bpm">
                      <button type="button" onClick={() => adjustBpm(-5)}>-5</button>
                      <button type="button" onClick={() => adjustBpm(-1)}>-1</button>
                      <strong>{bpm} BPM</strong>
                      <button type="button" onClick={() => adjustBpm(1)}>+1</button>
                      <button type="button" onClick={() => adjustBpm(5)}>+5</button>
                    </div>
                    <div className="mt-metro-popover-sigs">
                      {TIME_SIGNATURES.map((sig) => (
                        <button
                          key={sig.label}
                          type="button"
                          className={
                            beatsPerBar === sig.beats && beatUnit === sig.unit ? 'is-active' : ''
                          }
                          onClick={() => selectTimeSignature(sig.beats, sig.unit)}
                        >
                          {sig.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="mt-stats-capsule is-compact">
              <span><strong>{summary.currentStreak}</strong>连对</span>
              <span className="mt-stats-divider">|</span>
              <span><strong>{accuracyPct}</strong></span>
            </div>
          </div>
        </div>

        <div className="mt-topbar-compact-inst">{renderInstrumentSwitcher()}</div>
      </header>
    );
  }

  // ==================== Windows 桌面端单行窄顶栏 ====================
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

      <div className="mt-topbar-center">{renderInstrumentSwitcher()}</div>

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

        {capabilities.supportsVirtualKeyboardPiano && (
          <button
            type="button"
            data-testid="kbd-piano-toggle"
            className={`mt-kbd-toggle ${kbdPianoOn ? 'is-on' : ''}`}
            title="开启后可用电脑键盘 A W S E D F T G Y H U J K 直接弹奏音符"
            onClick={toggleKeyboardPiano}
          >
            键盘琴键:{kbdPianoOn ? '开' : '关'}
          </button>
        )}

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
