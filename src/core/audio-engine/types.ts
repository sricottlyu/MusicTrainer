export type BuiltinInstrumentId =
  | 'piano'
  | 'electric-clean'
  | 'electric-overdrive'
  | 'electric-distortion';

export type InstrumentId = BuiltinInstrumentId | (string & {});

export type ChordPlayMode =
  | 'block'
  | 'arpeggio-up'
  | 'arpeggio-down'
  | 'arpeggio-then-block';

export interface PlayOptions {
  durationSec?: number;
  velocity?: number;
  arpeggioGapSec?: number;
  /** 为 true 时分解播放严格保持传入 midis 顺序（如用于下行音程高音→低音播音），否则按升序排列 */
  preserveOrder?: boolean;
}

export interface InstrumentOption {
  id: InstrumentId;
  label: string;
  isBuiltin: boolean;
}

export interface CustomSoundpackExternalItem {
  id: string;
  label: string;
  packDirName: string;
  samples: Record<string, string>;
}

export interface CustomSoundpackProvider {
  scanCustomSoundpacks: () => Promise<CustomSoundpackExternalItem[]>;
  readCustomSampleBuffer: (packDirName: string, fileName: string) => Promise<ArrayBuffer>;
}

/** 最小化的 Web Audio 上下文抽象，方便脱离真实声卡在单元测试中精确断言节点拓扑 */
export interface AudioContextLike {
  readonly currentTime: number;
  readonly state: AudioContextState;
  readonly destination: unknown;
  resume(): Promise<void>;
  close?(): Promise<void>;
  decodeAudioData(audioData: ArrayBuffer): Promise<AudioBuffer>;
  createGain(): GainNode;
  createBufferSource(): AudioBufferSourceNode;
  createBiquadFilter(): BiquadFilterNode;
  createWaveShaper(): WaveShaperNode;
  createConvolver(): ConvolverNode;
  createOscillator(): OscillatorNode;
}

export interface IAudioEngine {
  readonly currentInstrument: InstrumentId;
  listInstruments(): Promise<InstrumentOption[]>;
  setInstrument(id: InstrumentId): Promise<void>;
  unlock(): Promise<void>;
  dispose(): Promise<void>;
  playNote(midi: number, options?: PlayOptions): string;
  stopNote(voiceId: string): void;
  stopAll(): void;
  playChord(midis: number[], mode: ChordPlayMode, options?: PlayOptions): Promise<void>;
  playCadence(chords: number[][], stepGapSec?: number): Promise<void>;
}

export interface MetronomeTickEvent {
  beatIndex: number;
  isAccent: boolean;
  audioTime: number;
}

export interface IMetronomeEngine {
  readonly isRunning: boolean;
  readonly bpm: number;
  readonly beatsPerBar: number;
  start(): void;
  stop(): void;
  dispose(): void;
  setBpm(bpm: number): void;
  setTimeSignature(beatsPerBar: number, beatUnit?: 4 | 8): void;
  onTick(listener: (tick: MetronomeTickEvent) => void): () => void;
}
