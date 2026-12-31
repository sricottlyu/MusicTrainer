import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../../../App';
import type { IAudioEngine, IMetronomeEngine } from '../../../core/audio-engine';
import { createInputService, type NoteInputEvent } from '../../../core/input-service';
import { createMemoryStorageAdapter, createStatsService } from '../../../core/stats-adaptive';

function createTestHarness() {
  let currentInst = 'piano';
  const playedChords: number[][] = [];
  const playedNotes: number[] = [];

  const audio: IAudioEngine = {
    get currentInstrument() {
      return currentInst;
    },
    listInstruments: async () => [
      { id: 'piano', label: '三角钢琴', isBuiltin: true },
      { id: 'electric-clean', label: '电吉他·清音', isBuiltin: true },
      { id: 'electric-overdrive', label: '电吉他·过载', isBuiltin: true },
      { id: 'electric-distortion', label: '电吉他·失真', isBuiltin: true },
    ],
    setInstrument: vi.fn(async (id: string) => {
      currentInst = id;
    }),
    unlock: vi.fn(async () => {}),
    dispose: vi.fn(async () => {}),
    playNote: vi.fn((midi: number) => {
      playedNotes.push(midi);
      return `v_${midi}`;
    }),
    stopNote: vi.fn(),
    stopAll: vi.fn(),
    playChord: vi.fn(async (midis: number[]) => {
      playedChords.push(midis);
    }),
    playCadence: vi.fn(async () => {}),
  };

  let metroRunning = false;
  let metroBpm = 100;
  const metronome: IMetronomeEngine = {
    get isRunning() {
      return metroRunning;
    },
    get bpm() {
      return metroBpm;
    },
    beatsPerBar: 4,
    start: vi.fn(() => {
      metroRunning = true;
    }),
    stop: vi.fn(() => {
      metroRunning = false;
    }),
    dispose: vi.fn(),
    setBpm: vi.fn((b: number) => {
      metroBpm = b;
    }),
    setTimeSignature: vi.fn(),
    onTick: () => () => {},
  };

  const midiNoteOnCallbacks: Array<(e: NoteInputEvent) => void> = [];
  const baseInput = createInputService({ midiAccessProvider: async () => null });
  const origOnNoteOn = baseInput.onNoteOn.bind(baseInput);
  baseInput.onNoteOn = (fn) => {
    midiNoteOnCallbacks.push(fn);
    return origOnNoteOn(fn);
  };

  const emitMidiBurst = (midis: number[]) => {
    for (const midi of midis) {
      for (const cb of midiNoteOnCallbacks) {
        cb({ midi, velocity: 0.9, source: 'midi', timestamp: Date.now() });
      }
    }
  };

  const storage = createMemoryStorageAdapter();
  const stats = createStatsService(storage);

  return { audio, metronome, input: baseInput, storage, stats, playedChords, playedNotes, emitMidiBurst };
}

describe('宿主外壳与 ear-trainer 综合练耳插件集成测试', () => {
  it('启动后零设置弹窗直入第 1 题，顶栏音色切换立即生效，题型切换顺延至下一题生效', async () => {
    const h = createTestHarness();
    await act(async () => {
      render(
        <App
          services={{
            audio: h.audio,
            metronome: h.metronome,
            input: h.input,
            storage: h.storage,
            stats: h.stats,
          }}
        />
      );
    });

    // 1. 宿主外壳挂载并直接展示第 1 题（默认音程模式 + 选项按钮视图）
    expect(screen.getByTestId('app-shell')).toBeInTheDocument();
    expect(screen.getByTestId('question-counter')).toHaveTextContent('第 1 题');

    // 2. 顶栏切换至电吉他·失真，当场立即调用 audio.setInstrument
    await act(async () => {
      fireEvent.click(screen.getByTestId('global-inst-electric-distortion'));
    });
    expect(h.audio.setInstrument).toHaveBeenCalledWith('electric-distortion');

    // 3. 切换作答视图到吉他指板属于 immediate 参数，当场渲染出指板组件
    await act(async () => {
      fireEvent.click(screen.getByTestId('view-pill-fretboard'));
    });
    expect(screen.getByTestId('fretboard-scroll-viewport')).toBeInTheDocument();

    // 4. 切换练习题型到“和弦”属于 next-question 参数，当前第 1 题不被打断并出现顺延提示，点下一题后才切到和弦
    await act(async () => {
      fireEvent.click(screen.getByTestId('mode-pill-chord'));
    });
    expect(screen.getByTestId('pending-settings-banner')).toBeInTheDocument();
    expect(screen.getByTestId('question-counter')).toHaveTextContent('第 1 题');

    await act(async () => {
      fireEvent.click(screen.getByTestId('next-question-btn'));
    });
    expect(screen.getByTestId('question-counter')).toHaveTextContent('第 2 题');
    expect(screen.queryByTestId('pending-settings-banner')).toBeNull();
  });

  it('开启“提示根音”时用 MIDI 同时拍下含根音的完整三和弦，能防批处理丢音并智能吸收重复根音判对 (Review Focus #2 & #3)', async () => {
    const h = createTestHarness();
    await act(async () => {
      render(
        <App
          services={{
            audio: h.audio,
            metronome: h.metronome,
            input: h.input,
            storage: h.storage,
            stats: h.stats,
          }}
        />
      );
    });

    // 切换到和弦模式并立即跳到新题，切到钢琴窗作答且关闭答对自动跳题以便断言判对状态
    await act(async () => {
      fireEvent.click(screen.getByTestId('mode-pill-chord'));
      fireEvent.click(screen.getByTestId('next-question-btn'));
      fireEvent.click(screen.getByTestId('view-pill-piano'));
      fireEvent.click(screen.getByTestId('auto-next-chip'));
    });

    // 从调试属性读取当前随机生成的目标和弦物理 MIDI 音集（包含根音与其余构成音）
    const stageEl = screen.getByTestId('ear-trainer-stage');
    const targetMidis = (stageEl.getAttribute('data-target-midis') ?? '')
      .split(',')
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    expect(targetMidis.length).toBeGreaterThanOrEqual(2);

    // Review Focus #2 & #3：模拟电钢琴手在同一毫秒内把包含已提示根音在内的全部和弦音一起拍下
    await act(async () => {
      h.emitMidiBurst(targetMidis);
    });

    expect(screen.getByTestId('feedback-banner')).toHaveTextContent('回答正确');
  });

  it('答错后停留在自由试弹对比态，提供 [听我的答案] 与 [听正确答案] AB 对比且自由试弹不重复计分', async () => {
    const h = createTestHarness();
    await act(async () => {
      render(
        <App
          services={{
            audio: h.audio,
            metronome: h.metronome,
            input: h.input,
            storage: h.storage,
            stats: h.stats,
          }}
        />
      );
    });

    const stageEl = screen.getByTestId('ear-trainer-stage');
    const correctOptionId = stageEl.getAttribute('data-correct-option-id');

    // 故意找一个不等于正确答案的选项按钮点击
    const allOptionBtns = screen.getAllByTestId(/^option-btn-/);
    const wrongBtn = allOptionBtns.find(
      (btn) => btn.getAttribute('data-testid') !== `option-btn-${correctOptionId}`
    )!;
    await act(async () => {
      fireEvent.click(wrongBtn);
    });

    expect(screen.getByTestId('feedback-banner')).toHaveTextContent('回答错误');
    expect(screen.getByTestId('ab-play-mine-btn')).toBeInTheDocument();
    expect(screen.getByTestId('ab-play-correct-btn')).toBeInTheDocument();

    const attemptsAfterWrong = h.stats.getSessionSummary('ear-trainer').totalAttempts;
    expect(attemptsAfterWrong).toBe(1);

    // 切换到钢琴窗自由试弹若干琴键：必须发声，但绝不能增加答题次数或覆盖判分结果
    await act(async () => {
      fireEvent.click(screen.getByTestId('view-pill-piano'));
    });
    await act(async () => {
      fireEvent.pointerDown(screen.getByTestId('piano-key-60'));
    });
    expect(h.audio.playNote).toHaveBeenCalledWith(60, { velocity: 0.85 });
    expect(h.stats.getSessionSummary('ear-trainer').totalAttempts).toBe(1);
  });

  it('冷启动自动还原上次持久化的题型配置，并暴露下行音程、和弦转位及五线谱谱号切换控件', async () => {
    const h = createTestHarness();
    await h.storage.writeJson('ear-trainer', 'nextSettings', {
      mode: 'chord',
      allowInversions: true,
    });

    await act(async () => {
      render(
        <App
          services={{
            audio: h.audio,
            metronome: h.metronome,
            input: h.input,
            storage: h.storage,
            stats: h.stats,
          }}
        />
      );
    });

    // 启动即直接还原为和弦模式第 1 题，不残留“下一题生效”横幅，且可见和弦转位开关、谱号选择器与参考音“关闭”选项
    expect(screen.queryByTestId('pending-settings-banner')).toBeNull();
    expect(screen.getByTestId('inversion-chip')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('staff-clef-select')).toBeInTheDocument();
    const refSelect = screen.getByTestId('ref-select');
    expect(refSelect).toHaveTextContent('关闭');
    expect(refSelect).not.toHaveTextContent('无');

    // 切回音程题并进入下一题后可见下行音程开关芯片
    await act(async () => {
      fireEvent.click(screen.getByTestId('mode-pill-interval'));
      fireEvent.click(screen.getByTestId('next-question-btn'));
    });
    expect(screen.getByTestId('descending-chip')).toHaveAttribute('aria-pressed', 'false');
  });

  it('Android 触屏模式隐藏键盘琴键开关与 <kbd> 角标，并提供紧凑顶栏、节拍器弹窗与参数抽屉', async () => {
    const h = createTestHarness();
    await act(async () => {
      render(
        <App
          services={{
            audio: h.audio,
            metronome: h.metronome,
            input: h.input,
            storage: h.storage,
            stats: h.stats,
          }}
          platformCapabilities={{
            platformType: 'android',
            isTouchPrimary: true,
            supportsKeyboardShortcuts: false,
            supportsVirtualKeyboardPiano: false,
            supportsCustomSoundpacks: false,
            supportsHaptics: true,
          }}
        />
      );
    });

    // 1. 紧凑顶栏与无桌面键盘冗余要素
    expect(screen.getByTestId('app-shell')).toHaveAttribute('data-platform', 'android');
    expect(screen.getByTestId('topbar-compact')).toBeInTheDocument();
    expect(screen.queryByTestId('kbd-piano-toggle')).toBeNull();
    expect(document.querySelectorAll('kbd').length).toBe(0);

    // 2. 节拍器紧凑悬浮面板可打开
    await act(async () => {
      fireEvent.click(screen.getByTestId('mobile-metro-btn'));
    });
    expect(screen.getByTestId('mobile-metro-popover')).toBeInTheDocument();

    // 3. 参数抽屉默认收起，点击“参数”按钮展开后可访问全部设置
    expect(screen.queryByTestId('mobile-params-drawer')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByTestId('mobile-params-toggle'));
    });
    expect(screen.getByTestId('mobile-params-drawer')).toBeInTheDocument();
    expect(screen.getByTestId('ref-select')).toBeInTheDocument();
  });

  it('和弦模式下用跨八度转位音集在钢琴窗作答判对后，反馈态零标红琴键', async () => {
    const h = createTestHarness();
    await act(async () => {
      render(
        <App
          services={{
            audio: h.audio,
            metronome: h.metronome,
            input: h.input,
            storage: h.storage,
            stats: h.stats,
          }}
        />
      );
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('mode-pill-chord'));
      fireEvent.click(screen.getByTestId('next-question-btn'));
      fireEvent.click(screen.getByTestId('view-pill-piano'));
      fireEvent.click(screen.getByTestId('auto-next-chip'));
    });

    const stageEl = screen.getByTestId('ear-trainer-stage');
    const targetMidis = (stageEl.getAttribute('data-target-midis') ?? '')
      .split(',')
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    expect(targetMidis.length).toBeGreaterThanOrEqual(2);

    // 将非根音全体移高八度（确保仍在钢琴 88 键范围内）作为合法转位/跨八度作答
    const octaveShifted = targetMidis.map((midi, idx) =>
      idx === 0 ? midi : midi + 12 <= 108 ? midi + 12 : midi - 12
    );

    await act(async () => {
      h.emitMidiBurst(octaveShifted);
    });

    expect(screen.getByTestId('feedback-banner')).toHaveTextContent('回答正确');
    expect(document.querySelectorAll('.mt-piano-key.status-wrong').length).toBe(0);
  });
});
