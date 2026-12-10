import type { AudioContextLike, IMetronomeEngine, MetronomeTickEvent } from './types';

const MIN_BPM = 30;
const MAX_BPM = 240;
const LOOKAHEAD_INTERVAL_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.1;

export interface CreateMetronomeOptions {
  audioContextFactory?: () => AudioContextLike;
}

/**
 * 基于 Web Audio 硬件时钟的前瞻双时钟高精度节拍器（Lookahead Scheduler）
 * 即使主界面渲染复杂动画，节拍间隔仍由声卡硬件时钟严格锁定不掉拍
 */
export function createMetronomeEngine(options: CreateMetronomeOptions = {}): IMetronomeEngine {
  let ctx: AudioContextLike | null = null;
  let running = false;
  let currentBpm = 100;
  let currentBeatsPerBar = 4;
  let currentBeatUnit: 4 | 8 = 4;
  let nextNoteTime = 0;
  let currentBeatIndex = 0;
  let timerId: ReturnType<typeof setInterval> | null = null;

  const tickListeners = new Set<(tick: MetronomeTickEvent) => void>();

  function ensureContext(): AudioContextLike {
    if (!ctx) {
      if (options.audioContextFactory) {
        ctx = options.audioContextFactory();
      } else {
        const AudioCtx =
          globalThis.AudioContext ||
          (globalThis as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AudioCtx() as unknown as AudioContextLike;
      }
    }
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  }

  /**
   * 在精确的硬件音频时间戳调度一声清脆的木鱼脉冲节拍声（仅用于节拍器点击脉冲）
   */
  function scheduleClickPulse(audioCtx: AudioContextLike, time: number, isAccent: boolean): void {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'triangle';
    const startFreq = isAccent ? 1320 : 880;
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.45, time + 0.035);

    gain.gain.setValueAtTime(isAccent ? 0.45 : 0.25, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);

    osc.connect(gain);
    gain.connect(audioCtx.destination as AudioNode);

    osc.start(time);
    osc.stop(time + 0.045);
  }

  function schedulerTick(): void {
    if (!running) return;
    const audioCtx = ensureContext();

    while (nextNoteTime < audioCtx.currentTime + SCHEDULE_AHEAD_SEC) {
      const beatIndex = currentBeatIndex;
      const isAccent = beatIndex === 0;
      const scheduledTime = nextNoteTime;

      scheduleClickPulse(audioCtx, scheduledTime, isAccent);
      for (const listener of tickListeners) {
        listener({ beatIndex, isAccent, audioTime: scheduledTime });
      }

      const quarterNoteSec = 60 / currentBpm;
      const stepSec = currentBeatUnit === 8 ? quarterNoteSec / 2 : quarterNoteSec;
      nextNoteTime += stepSec;
      currentBeatIndex = (currentBeatIndex + 1) % currentBeatsPerBar;
    }
  }

  return {
    get isRunning(): boolean {
      return running;
    },
    get bpm(): number {
      return currentBpm;
    },
    get beatsPerBar(): number {
      return currentBeatsPerBar;
    },

    start(): void {
      if (running) return;
      const audioCtx = ensureContext();
      running = true;
      currentBeatIndex = 0;
      nextNoteTime = audioCtx.currentTime + 0.01;
      schedulerTick();
      timerId = setInterval(schedulerTick, LOOKAHEAD_INTERVAL_MS);
    },

    stop(): void {
      if (!running) return;
      running = false;
      if (timerId !== null) {
        clearInterval(timerId);
        timerId = null;
      }
    },

    setBpm(bpm: number): void {
      if (!Number.isFinite(bpm)) return;
      currentBpm = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
    },

    setTimeSignature(beatsPerBar: number, beatUnit: 4 | 8 = 4): void {
      currentBeatsPerBar = Math.max(1, Math.min(12, Math.round(beatsPerBar)));
      currentBeatUnit = beatUnit;
      currentBeatIndex = currentBeatIndex % currentBeatsPerBar;
    },

    onTick(listener: (tick: MetronomeTickEvent) => void): () => void {
      tickListeners.add(listener);
      return () => tickListeners.delete(listener);
    },
  };
}
