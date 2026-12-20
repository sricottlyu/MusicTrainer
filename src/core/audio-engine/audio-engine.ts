import {
  createSharedAudioContextProvider,
  type SharedAudioContextProvider,
} from './audio-context-provider';
import { createGuitarAmpRig, type GuitarAmpRig, type GuitarToneMode } from './guitar-fx';
import type {
  AudioContextLike,
  ChordPlayMode,
  CustomSoundpackExternalItem,
  CustomSoundpackProvider,
  IAudioEngine,
  InstrumentId,
  InstrumentOption,
  PlayOptions,
} from './types';

export const BUILTIN_INSTRUMENTS: readonly InstrumentOption[] = [
  { id: 'piano', label: '三角钢琴', isBuiltin: true },
  { id: 'electric-clean', label: '电吉他·清音', isBuiltin: true },
  { id: 'electric-overdrive', label: '电吉他·过载', isBuiltin: true },
  { id: 'electric-distortion', label: '电吉他·失真', isBuiltin: true },
];

/**
 * 在已加载的采样键位列表中寻找距离目标音高物理半音最近的基准采样键位
 */
export function findNearestSampleMidi(targetMidi: number, availableMidis: readonly number[]): number {
  if (availableMidis.length === 0) {
    throw new Error('当前音色未加载任何有效采样');
  }
  let best = availableMidis[0];
  let bestDist = Math.abs(targetMidi - best);

  for (let i = 1; i < availableMidis.length; i++) {
    const candidate = availableMidis[i];
    const dist = Math.abs(targetMidi - candidate);
    if (dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * 计算从基准采样音高微调插值到目标音高的播放速率倍率
 */
export function computePlaybackRate(targetMidi: number, sampleMidi: number): number {
  return Math.pow(2, (targetMidi - sampleMidi) / 12);
}

interface SampleBank {
  midis: number[];
  buffers: Map<number, AudioBuffer>;
}

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gainNode: GainNode;
  currentGain: number;
  releaseTimer: ReturnType<typeof setTimeout> | null;
  released: boolean;
}

export interface CreateAudioEngineOptions {
  contextProvider?: SharedAudioContextProvider;
  audioContextFactory?: () => AudioContextLike;
  fetcher?: typeof fetch;
  samplesBaseUrl?: string;
  customSoundpackProvider?: CustomSoundpackProvider;
}

/**
 * 创建多采样真实音源与电吉他 Cab IR 音频引擎
 */
export function createAudioEngine(options: CreateAudioEngineOptions = {}): IAudioEngine {
  const fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
  const baseUrl = (options.samplesBaseUrl ?? './samples').replace(/\/$/, '');
  const ownsProvider = !options.contextProvider;
  const contextProvider =
    options.contextProvider ?? createSharedAudioContextProvider(options.audioContextFactory);

  let activeInstrument: InstrumentId = 'piano';
  let activeGuitarRig: GuitarAmpRig | null = null;
  let pianoMasterBus: GainNode | null = null;

  const bankCache = new Map<string, Promise<SampleBank>>();
  const resolvedBanks = new Map<string, SampleBank>();
  const cabIrCache = new Map<'overdrive' | 'distortion', AudioBuffer>();
  const customPacks = new Map<string, CustomSoundpackExternalItem>();

  const activeVoices = new Map<string, ActiveVoice>();
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  const pendingWaitResolvers = new Set<() => void>();
  let voiceCounter = 0;
  let playbackGeneration = 0;
  let instrumentRequestSeq = 0;

  function ensureContext(): AudioContextLike {
    return contextProvider.getContext();
  }

  async function loadBuiltinBank(folder: 'piano' | 'electric-clean'): Promise<SampleBank> {
    if (resolvedBanks.has(folder)) {
      return resolvedBanks.get(folder)!;
    }
    if (bankCache.has(folder)) {
      return bankCache.get(folder)!;
    }

    const promise = (async () => {
      const audioCtx = ensureContext();
      const manifestRes = await fetcher(`${baseUrl}/${folder}/manifest.json`);
      const manifest = (await manifestRes.json()) as { samples: Record<string, string> };

      const buffers = new Map<number, AudioBuffer>();
      const entries = Object.entries(manifest.samples);
      await Promise.all(
        entries.map(async ([midiStr, file]) => {
          const res = await fetcher(`${baseUrl}/${folder}/${file}`);
          const arrayBuf = await res.arrayBuffer();
          const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
          buffers.set(Number(midiStr), decoded);
        })
      );

      const midis = [...buffers.keys()].sort((a, b) => a - b);
      const bank: SampleBank = { midis, buffers };
      resolvedBanks.set(folder, bank);
      return bank;
    })();

    bankCache.set(folder, promise);
    return promise;
  }

  async function loadCustomBank(packId: string): Promise<SampleBank> {
    if (resolvedBanks.has(packId)) {
      return resolvedBanks.get(packId)!;
    }
    if (bankCache.has(packId)) {
      return bankCache.get(packId)!;
    }

    const provider = options.customSoundpackProvider;
    const pack = customPacks.get(packId);
    if (!provider || !pack) {
      throw new Error(`未找到自定义音源包: ${packId}`);
    }

    const promise = (async () => {
      const audioCtx = ensureContext();
      const buffers = new Map<number, AudioBuffer>();
      await Promise.all(
        Object.entries(pack.samples).map(async ([midiStr, fileName]) => {
          const rawBuf = await provider.readCustomSampleBuffer(pack.packDirName, fileName);
          const decoded = await audioCtx.decodeAudioData(rawBuf.slice(0));
          buffers.set(Number(midiStr), decoded);
        })
      );
      const bank: SampleBank = {
        midis: [...buffers.keys()].sort((a, b) => a - b),
        buffers,
      };
      resolvedBanks.set(packId, bank);
      return bank;
    })();

    bankCache.set(packId, promise);
    return promise;
  }

  async function loadCabIr(kind: 'overdrive' | 'distortion'): Promise<AudioBuffer | null> {
    if (cabIrCache.has(kind)) {
      return cabIrCache.get(kind)!;
    }
    try {
      const audioCtx = ensureContext();
      const file = kind === 'overdrive' ? 'overdrive-cab.wav' : 'distortion-cab.wav';
      const res = await fetcher(`${baseUrl}/cab-irs/${file}`);
      const ab = await res.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(ab.slice(0));
      cabIrCache.set(kind, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  function getBankKeyForInstrument(id: InstrumentId): string {
    if (id === 'electric-clean' || id === 'electric-overdrive' || id === 'electric-distortion') {
      return 'electric-clean';
    }
    if (id === 'piano') {
      return 'piano';
    }
    return id;
  }

  function isGuitarTone(id: InstrumentId): id is GuitarToneMode {
    return id === 'electric-clean' || id === 'electric-overdrive' || id === 'electric-distortion';
  }

  function getTargetInputBus(audioCtx: AudioContextLike): AudioNode {
    if (isGuitarTone(activeInstrument)) {
      if (!activeGuitarRig) {
        const irKind =
          activeInstrument === 'electric-overdrive'
            ? 'overdrive'
            : activeInstrument === 'electric-distortion'
              ? 'distortion'
              : null;
        const irBuf = irKind ? (cabIrCache.get(irKind) ?? null) : null;
        activeGuitarRig = createGuitarAmpRig(audioCtx, activeInstrument, irBuf);
      }
      return activeGuitarRig.inputSumBus;
    }

    if (!pianoMasterBus) {
      pianoMasterBus = audioCtx.createGain();
      pianoMasterBus.gain.value = 0.88;
      pianoMasterBus.connect(audioCtx.destination as AudioNode);
    }
    return pianoMasterBus;
  }

  function releaseVoiceSmoothly(voiceId: string, fadeSec = 0.08): void {
    const voice = activeVoices.get(voiceId);
    if (!voice || voice.released) return;
    voice.released = true;

    if (voice.releaseTimer) {
      clearTimeout(voice.releaseTimer);
      voice.releaseTimer = null;
    }

    const now = contextProvider.getContext().currentTime;
    try {
      voice.gainNode.gain.cancelScheduledValues(now);
      voice.gainNode.gain.setValueAtTime(Math.max(0.0001, voice.currentGain), now);
      voice.gainNode.gain.exponentialRampToValueAtTime(0.0001, now + fadeSec);
      voice.source.stop(now + fadeSec + 0.005);
    } catch {
      // 忽略已自然播放结束的声部
    }
    activeVoices.delete(voiceId);
  }

  function triggerBankNote(midi: number, bank: SampleBank, voiceId: string, opts?: PlayOptions): void {
    const audioCtx = ensureContext();
    const nearestMidi = findNearestSampleMidi(midi, bank.midis);
    const buffer = bank.buffers.get(nearestMidi);
    if (!buffer) return;

    const velocity = Math.min(1, Math.max(0.05, opts?.velocity ?? 0.85));
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = computePlaybackRate(midi, nearestMidi);

    const voiceGain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    // 4ms 微淡入，消除采样起始零交叉微小偏移带来的脉冲杂音
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(velocity, now + 0.004);

    const bus = getTargetInputBus(audioCtx);
    source.connect(voiceGain);
    voiceGain.connect(bus);

    let releaseTimer: ReturnType<typeof setTimeout> | null = null;
    if (opts?.durationSec !== undefined && opts.durationSec > 0) {
      releaseTimer = setTimeout(() => {
        pendingTimers.delete(releaseTimer!);
        releaseVoiceSmoothly(voiceId, 0.08);
      }, opts.durationSec * 1000);
      pendingTimers.add(releaseTimer);
    }

    activeVoices.set(voiceId, {
      source,
      gainNode: voiceGain,
      currentGain: velocity,
      releaseTimer,
      released: false,
    });

    source.onended = () => {
      activeVoices.delete(voiceId);
    };

    source.start(now);
  }

  function waitCancelable(ms: number, expectedGen: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (expectedGen !== playbackGeneration) {
        resolve(false);
        return;
      }
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        pendingTimers.delete(timer);
        pendingWaitResolvers.delete(onAbort);
        resolve(false);
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        pendingTimers.delete(timer);
        pendingWaitResolvers.delete(onAbort);
        resolve(expectedGen === playbackGeneration);
      }, ms);

      pendingTimers.add(timer);
      pendingWaitResolvers.add(onAbort);
    });
  }

  async function ensureInstrumentReady(id: InstrumentId): Promise<SampleBank> {
    const bankKey = getBankKeyForInstrument(id);
    const bankPromise =
      bankKey === 'piano' || bankKey === 'electric-clean'
        ? loadBuiltinBank(bankKey)
        : loadCustomBank(bankKey);

    if (id === 'electric-overdrive') {
      const [bank] = await Promise.all([bankPromise, loadCabIr('overdrive')]);
      return bank;
    }
    if (id === 'electric-distortion') {
      const [bank] = await Promise.all([bankPromise, loadCabIr('distortion')]);
      return bank;
    }
    return bankPromise;
  }

  return {
    get currentInstrument(): InstrumentId {
      return activeInstrument;
    },

    async listInstruments(): Promise<InstrumentOption[]> {
      const result: InstrumentOption[] = [...BUILTIN_INSTRUMENTS];
      if (options.customSoundpackProvider) {
        const scanned = await options.customSoundpackProvider.scanCustomSoundpacks();
        for (const pack of scanned) {
          customPacks.set(pack.id, pack);
          result.push({ id: pack.id, label: pack.label, isBuiltin: false });
        }
      }
      return result;
    },

    async setInstrument(id: InstrumentId): Promise<void> {
      const reqSeq = ++instrumentRequestSeq;
      const audioCtx = ensureContext();
      await ensureInstrumentReady(id);
      // 防乱序覆盖：若等待加载期间用户又切换了新音色，则丢弃本次过期切换
      if (reqSeq !== instrumentRequestSeq) {
        return;
      }

      if (activeInstrument !== id) {
        // 切换音色时释放旧的电吉他效果链，按新音色重建
        if (activeGuitarRig) {
          activeGuitarRig.dispose();
          activeGuitarRig = null;
        }
        activeInstrument = id;
      }
      getTargetInputBus(audioCtx);
    },

    async unlock(): Promise<void> {
      await contextProvider.unlock();
    },

    async dispose(): Promise<void> {
      this.stopAll();
      if (activeGuitarRig) {
        activeGuitarRig.dispose();
        activeGuitarRig = null;
      }
      if (pianoMasterBus) {
        try {
          pianoMasterBus.disconnect();
        } catch {
          // 忽略已断开总线
        }
        pianoMasterBus = null;
      }
      if (ownsProvider) {
        await contextProvider.dispose();
      }
    },

    playNote(midi: number, opts?: PlayOptions): string {
      const voiceId = `v_${++voiceCounter}`;
      const bankKey = getBankKeyForInstrument(activeInstrument);
      const loaded = resolvedBanks.get(bankKey);

      if (loaded) {
        triggerBankNote(midi, loaded, voiceId, opts);
      } else {
        const gen = playbackGeneration;
        void ensureInstrumentReady(activeInstrument).then((bank) => {
          if (gen === playbackGeneration) {
            triggerBankNote(midi, bank, voiceId, opts);
          }
        });
      }
      return voiceId;
    },

    stopNote(voiceId: string): void {
      releaseVoiceSmoothly(voiceId, 0.08);
    },

    stopAll(): void {
      // 递增世代号并立即清理所有排队中的分解/终止式定时器，彻底杜绝旧题残音窜入下一题
      playbackGeneration += 1;
      for (const timer of pendingTimers) {
        clearTimeout(timer);
      }
      pendingTimers.clear();

      for (const abortResolve of [...pendingWaitResolvers]) {
        abortResolve();
      }
      pendingWaitResolvers.clear();

      for (const id of [...activeVoices.keys()]) {
        releaseVoiceSmoothly(id, 0.06);
      }
    },

    async playChord(midis: number[], mode: ChordPlayMode, opts?: PlayOptions): Promise<void> {
      if (midis.length === 0) return;
      const gen = playbackGeneration;
      await contextProvider.unlock();
      await ensureInstrumentReady(activeInstrument);
      if (gen !== playbackGeneration) return;

      const durationSec = opts?.durationSec ?? 1.15;
      const gapMs = (opts?.arpeggioGapSec ?? 0.32) * 1000;
      // preserveOrder 为 true 时严格按传入顺序分解播音（修复下行音程被强行升序播成上行音程的 Bug）
      const sequence = opts?.preserveOrder ? [...midis] : [...midis].sort((a, b) => a - b);
      const sortedDown = [...midis].sort((a, b) => b - a);

      if (mode === 'block') {
        for (const m of sequence) {
          this.playNote(m, { ...opts, durationSec });
        }
        await waitCancelable(durationSec * 1000, gen);
        return;
      }

      if (mode === 'arpeggio-up' || mode === 'arpeggio-down') {
        const seq = mode === 'arpeggio-up' ? sequence : sortedDown;
        for (let i = 0; i < seq.length; i++) {
          if (gen !== playbackGeneration) return;
          this.playNote(seq[i], { ...opts, durationSec: Math.max(0.55, durationSec * 0.8) });
          if (i < seq.length - 1) {
            const keepGoing = await waitCancelable(gapMs, gen);
            if (!keepGoing) return;
          }
        }
        return;
      }

      // arpeggio-then-block：先分解听清每个构成音（下行音程按高→低顺序），短暂停顿后再齐奏感受整体色彩
      for (let i = 0; i < sequence.length; i++) {
        if (gen !== playbackGeneration) return;
        this.playNote(sequence[i], { ...opts, durationSec: Math.max(0.45, opts?.arpeggioGapSec ?? 0.32) });
        const keepGoing = await waitCancelable(gapMs, gen);
        if (!keepGoing) return;
      }

      const pauseOk = await waitCancelable(gapMs * 0.65, gen);
      if (!pauseOk) return;

      for (const m of sequence) {
        this.playNote(m, { ...opts, durationSec });
      }
      await waitCancelable(durationSec * 1000, gen);
    },

    async playCadence(chords: number[][], stepGapSec = 0.48): Promise<void> {
      const gen = playbackGeneration;
      await contextProvider.unlock();
      await ensureInstrumentReady(activeInstrument);
      if (gen !== playbackGeneration) return;

      for (let i = 0; i < chords.length; i++) {
        if (gen !== playbackGeneration) return;
        const isLast = i === chords.length - 1;
        const dur = isLast ? stepGapSec * 1.6 : stepGapSec * 0.92;
        for (const m of chords[i]) {
          this.playNote(m, { durationSec: dur, velocity: isLast ? 0.85 : 0.72 });
        }
        const ok = await waitCancelable(stepGapSec * 1000, gen);
        if (!ok) return;
      }
    },
  };
}
