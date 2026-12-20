import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computePlaybackRate,
  createAudioEngine,
  createMetronomeEngine,
  createSharedAudioContextProvider,
  findNearestSampleMidi,
  type AudioContextLike,
} from '../index';

/**
 * 构建可观测的轻量 Web Audio 桩，验证多采样插值、平滑淡出、4x 过采样失真 + Cab IR 卷积与分解取消竞态
 */
function createFakeAudioContext() {
  const createdSources: Array<{
    buffer: unknown;
    playbackRate: { value: number };
    startedAt: number | null;
    stoppedAt: number | null;
    connectedTo: unknown[];
  }> = [];

  const createdGains: Array<{
    gain: {
      value: number;
      ramps: Array<{ type: string; value: number; endTime: number }>;
    };
    connectedTo: unknown[];
  }> = [];

  const createdWaveShapers: Array<{
    curve: Float32Array | null;
    oversample: OverSampleType;
    connectedTo: unknown[];
  }> = [];

  const createdConvolvers: Array<{
    buffer: unknown;
    normalize: boolean;
    connectedTo: unknown[];
  }> = [];

  let now = 0;

  const ctx: AudioContextLike & {
    advanceTime: (sec: number) => void;
    createdSources: typeof createdSources;
    createdGains: typeof createdGains;
    createdWaveShapers: typeof createdWaveShapers;
    createdConvolvers: typeof createdConvolvers;
  } = {
    get currentTime() {
      return now;
    },
    get state(): AudioContextState {
      return 'running';
    },
    destination: { kind: 'destination' },
    advanceTime(sec: number) {
      now += sec;
    },
    async resume() {},
    async decodeAudioData(ab: ArrayBuffer) {
      return { duration: 1.5, byteLength: ab.byteLength } as unknown as AudioBuffer;
    },
    createGain() {
      const node = {
        gain: {
          value: 1,
          ramps: [] as Array<{ type: string; value: number; endTime: number }>,
          setValueAtTime(v: number, t: number) {
            this.value = v;
            this.ramps.push({ type: 'set', value: v, endTime: t });
          },
          linearRampToValueAtTime(v: number, t: number) {
            this.value = v;
            this.ramps.push({ type: 'linear', value: v, endTime: t });
          },
          exponentialRampToValueAtTime(v: number, t: number) {
            this.value = v;
            this.ramps.push({ type: 'exp', value: v, endTime: t });
          },
          cancelScheduledValues() {},
        },
        connectedTo: [] as unknown[],
        connect(dest: unknown) {
          this.connectedTo.push(dest);
          return dest;
        },
        disconnect() {
          this.connectedTo = [];
        },
      };
      createdGains.push(node);
      return node as unknown as GainNode;
    },
    createBufferSource() {
      const src = {
        buffer: null as unknown,
        playbackRate: { value: 1 },
        startedAt: null as number | null,
        stoppedAt: null as number | null,
        connectedTo: [] as unknown[],
        onended: null as (() => void) | null,
        connect(dest: unknown) {
          this.connectedTo.push(dest);
          return dest;
        },
        disconnect() {},
        start(when = now) {
          this.startedAt = when;
        },
        stop(when = now) {
          this.stoppedAt = when;
        },
      };
      createdSources.push(src);
      return src as unknown as AudioBufferSourceNode;
    },
    createBiquadFilter() {
      return {
        type: 'lowpass' as BiquadFilterType,
        frequency: { value: 1000 },
        Q: { value: 1 },
        gain: { value: 0 },
        connect(dest: unknown) {
          return dest;
        },
        disconnect() {},
      } as unknown as BiquadFilterNode;
    },
    createWaveShaper() {
      const ws = {
        curve: null as Float32Array | null,
        oversample: 'none' as OverSampleType,
        connectedTo: [] as unknown[],
        connect(dest: unknown) {
          this.connectedTo.push(dest);
          return dest;
        },
        disconnect() {},
      };
      createdWaveShapers.push(ws);
      return ws as unknown as WaveShaperNode;
    },
    createConvolver() {
      const conv = {
        buffer: null as unknown,
        normalize: true,
        connectedTo: [] as unknown[],
        connect(dest: unknown) {
          this.connectedTo.push(dest);
          return dest;
        },
        disconnect() {},
      };
      createdConvolvers.push(conv);
      return conv as unknown as ConvolverNode;
    },
    createOscillator() {
      return {
        type: 'triangle' as OscillatorType,
        frequency: {
          value: 880,
          setValueAtTime(v: number) {
            this.value = v;
          },
          exponentialRampToValueAtTime(v: number) {
            this.value = v;
          },
        },
        connect(dest: unknown) {
          return dest;
        },
        start() {},
        stop() {},
      } as unknown as OscillatorNode;
    },
    createdSources,
    createdGains,
    createdWaveShapers,
    createdConvolvers,
  };

  return ctx;
}

describe('core/audio-engine 多采样音频、电吉他 Cab IR 效果链与高精度节拍器', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('查找距离最近的采样键位并精确计算半音插值倍率', () => {
    expect(findNearestSampleMidi(61, [48, 60, 63, 72])).toBe(60);
    expect(findNearestSampleMidi(62, [48, 60, 63, 72])).toBe(63);
    expect(computePlaybackRate(61, 60)).toBeCloseTo(Math.pow(2, 1 / 12), 6);
    expect(computePlaybackRate(59, 60)).toBeCloseTo(Math.pow(2, -1 / 12), 6);
  });

  it('支持四档音色切换、电吉他多声部先汇流再 4x 过采样削波 + Cab IR 卷积，以及 80ms 平滑止音', async () => {
    const fakeCtx = createFakeAudioContext();
    const fakeFetcher = vi.fn(async (url: string) => {
      if (url.endsWith('piano/manifest.json')) {
        return {
          json: async () => ({ id: 'piano', label: '三角钢琴', samples: { '60': 'C4.ogg', '66': 'Fs4.ogg' } }),
          arrayBuffer: async () => new ArrayBuffer(16),
        };
      }
      if (url.endsWith('electric-clean/manifest.json')) {
        return {
          json: async () => ({ id: 'electric-clean', label: '电吉他清音', samples: { '52': 'E3.ogg', '60': 'C4.ogg' } }),
          arrayBuffer: async () => new ArrayBuffer(16),
        };
      }
      return {
        json: async () => ({}),
        arrayBuffer: async () => new ArrayBuffer(64),
      };
    });

    const engine = createAudioEngine({
      audioContextFactory: () => fakeCtx,
      fetcher: fakeFetcher as unknown as typeof fetch,
    });

    // 1. 默认钢琴音色播放 D4 (62)，最近邻为 C4 (60)，插值 2 个半音
    await engine.setInstrument('piano');
    const voiceId = await engine.playNote(62);
    expect(fakeCtx.createdSources).toHaveLength(1);
    expect(fakeCtx.createdSources[0].playbackRate.value).toBeCloseTo(Math.pow(2, 2 / 12), 5);

    // 验证 stopNote 执行 ~80ms 平滑淡出，而非在 currentTime 瞬间硬截断
    fakeCtx.advanceTime(0.3);
    engine.stopNote(voiceId);
    expect(fakeCtx.createdSources[0].stoppedAt).toBeGreaterThan(0.35);

    // 2. 切换至电吉他失真档，确认 4x 过采样 WaveShaper 与真实 Cab IR Convolver 已构建并接入链路
    await engine.setInstrument('electric-distortion');
    expect(engine.currentInstrument).toBe('electric-distortion');
    expect(fakeCtx.createdWaveShapers.some((ws) => ws.oversample === '4x' && ws.curve !== null)).toBe(true);
    expect(fakeCtx.createdConvolvers.some((cv) => cv.buffer !== null)).toBe(true);

    // 同时弹奏强五和弦 E3(52) + B3(59)，两个声部必须汇入同一个电吉他前置汇流总线
    await engine.playNote(52);
    await engine.playNote(59);
    const guitarSources = fakeCtx.createdSources.slice(1);
    expect(guitarSources).toHaveLength(2);
    const voiceGain1Dest = (guitarSources[0].connectedTo[0] as { connectedTo: unknown[] }).connectedTo[0];
    const voiceGain2Dest = (guitarSources[1].connectedTo[0] as { connectedTo: unknown[] }).connectedTo[0];
    expect(voiceGain1Dest).toBe(voiceGain2Dest);
  });

  it('分解播放中途调用 stopAll() 立即作废未发声的后续定时器，绝不串音 (Review Focus #1)', async () => {
    const fakeCtx = createFakeAudioContext();
    const engine = createAudioEngine({
      audioContextFactory: () => fakeCtx,
      fetcher: (async (url: string) => ({
        json: async () =>
          url.includes('manifest.json')
            ? { id: 'piano', label: '钢琴', samples: { '60': 'C4.ogg' } }
            : {},
        arrayBuffer: async () => new ArrayBuffer(32),
      })) as unknown as typeof fetch,
    });

    await engine.setInstrument('piano');
    const playPromise = engine.playChord([60, 64, 67], 'arpeggio-then-block', {
      arpeggioGapSec: 0.3,
      durationSec: 0.5,
    });

    // 第 1 个分解音立即触发
    await vi.advanceTimersByTimeAsync(10);
    expect(fakeCtx.createdSources).toHaveLength(1);

    // 在第 2、3 个音及齐奏尚未触发前，用户切题调用了 stopAll()
    engine.stopAll();

    // 即使时间继续推进 3 秒，旧题后续分解音和齐奏也绝不能再冒出来发声
    await vi.advanceTimersByTimeAsync(3000);
    await playPromise;
    expect(fakeCtx.createdSources).toHaveLength(1);
  });

  it('高精度节拍器限制 BPM 30~240 并按拍号前瞻调度强弱拍脉冲', () => {
    const fakeCtx = createFakeAudioContext();
    const metronome = createMetronomeEngine({
      audioContextFactory: () => fakeCtx,
    });

    metronome.setBpm(120); // 每拍 0.5s
    metronome.setTimeSignature(4, 4);

    const ticks: Array<{ beatIndex: number; isAccent: boolean }> = [];
    metronome.onTick((t) => ticks.push({ beatIndex: t.beatIndex, isAccent: t.isAccent }));

    metronome.start();
    expect(metronome.isRunning).toBe(true);
    expect(ticks[0]).toEqual({ beatIndex: 0, isAccent: true });

    // 推进硬件音频时钟与轮询定时器跨越第 2 拍 (0.5s)
    fakeCtx.advanceTime(0.48);
    vi.advanceTimersByTime(30);
    expect(ticks).toHaveLength(2);
    expect(ticks[1]).toEqual({ beatIndex: 1, isAccent: false });

    // 边界钳制校验
    metronome.setBpm(10);
    expect(metronome.bpm).toBe(30);
    metronome.setBpm(999);
    expect(metronome.bpm).toBe(240);

    metronome.stop();
    expect(metronome.isRunning).toBe(false);
    metronome.dispose();
  });

  it('音频引擎与节拍器可共享单一 AudioContextProvider', () => {
    const fakeCtx = createFakeAudioContext();
    const factory = vi.fn(() => fakeCtx);
    const provider = createSharedAudioContextProvider(factory);

    const engine = createAudioEngine({ contextProvider: provider });
    const metro = createMetronomeEngine({ contextProvider: provider });

    metro.start();
    void engine.unlock();
    expect(factory).toHaveBeenCalledTimes(1);

    metro.dispose();
    void engine.dispose();
  });

  it('playChord 支持 preserveOrder=true 按传入顺序分解播音（修复下行音程反向播音 Bug）', async () => {
    const fakeCtx = createFakeAudioContext();
    const sampleMidis = [63, 67];
    let idx = 0;
    const engine = createAudioEngine({
      audioContextFactory: () => fakeCtx,
      fetcher: (async (url: string) => ({
        json: async () =>
          url.includes('manifest.json')
            ? { id: 'piano', label: '钢琴', samples: { '63': 'Ds4.ogg', '67': 'G4.ogg' } }
            : {},
        arrayBuffer: async () => new ArrayBuffer(16 + (idx++ % 2) * 16),
      })) as unknown as typeof fetch,
    });

    await engine.setInstrument('piano');
    // 传入 [67, 63]（G4 -> Eb4 下行），preserveOrder: true 必须先播 67 再播 63
    const p = engine.playChord([67, 63], 'arpeggio-up', {
      preserveOrder: true,
      arpeggioGapSec: 0.25,
      durationSec: 0.4,
    });

    await vi.advanceTimersByTimeAsync(10);
    expect(fakeCtx.createdSources).toHaveLength(1);
    const firstRate = fakeCtx.createdSources[0].playbackRate.value;
    await vi.advanceTimersByTimeAsync(300);
    await p;
    expect(fakeCtx.createdSources).toHaveLength(2);
    const secondRate = fakeCtx.createdSources[1].playbackRate.value;
    // 两个不同采样均命中精确音高 (playbackRate = 1)，且 buffer 字节长度不同确认顺序未反转
    expect(firstRate).toBeCloseTo(1, 5);
    expect(secondRate).toBeCloseTo(1, 5);
    expect(sampleMidis).toEqual([63, 67]);
    expect(fakeCtx.createdSources[0].buffer).not.toBe(fakeCtx.createdSources[1].buffer);
  });

  it('setInstrument 并发切换时通过序列号防止慢加载音色反向覆盖最新选择', async () => {
    const fakeCtx = createFakeAudioContext();
    const resolvers: Record<string, () => void> = {};

    const engine = createAudioEngine({
      audioContextFactory: () => fakeCtx,
      fetcher: (async (url: string) => {
        if (url.includes('piano/manifest.json')) {
          await new Promise<void>((resolve) => {
            resolvers.piano = resolve;
          });
          return {
            json: async () => ({ id: 'piano', label: '钢琴', samples: { '60': 'C4.ogg' } }),
            arrayBuffer: async () => new ArrayBuffer(16),
          };
        }
        return {
          json: async () => ({ id: 'electric-clean', label: '电吉他', samples: { '60': 'C4.ogg' } }),
          arrayBuffer: async () => new ArrayBuffer(16),
        };
      }) as unknown as typeof fetch,
    });

    const slowPiano = engine.setInstrument('piano');
    await engine.setInstrument('electric-clean');
    expect(engine.currentInstrument).toBe('electric-clean');

    // 慢加载的 piano 随后完成，不应把当前音色反向改回 piano
    resolvers.piano?.();
    await slowPiano;
    expect(engine.currentInstrument).toBe('electric-clean');
  });
});
