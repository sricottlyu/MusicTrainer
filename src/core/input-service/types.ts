export interface MidiDeviceInfo {
  id: string;
  name: string;
}

export interface NoteInputEvent {
  midi: number;
  velocity: number; // 归一化力度 0 ~ 1
  source: 'midi' | 'keyboard';
  timestamp: number;
}

export interface NoteOffInputEvent {
  midi: number;
  source: 'midi' | 'keyboard';
}

/** 全局训练流快捷动作 */
export type TrainingShortcutAction =
  | { type: 'replay' }
  | { type: 'reference' }
  | { type: 'next' }
  | { type: 'option'; index: number };

export interface FakeMidiInputLike {
  id: string;
  name?: string | null;
  state?: string;
  addEventListener: (type: 'midimessage', listener: (ev: { data: Uint8Array }) => void) => void;
  removeEventListener: (type: 'midimessage', listener: (ev: { data: Uint8Array }) => void) => void;
}

export interface FakeMidiAccessLike {
  inputs: ReadonlyMap<string, FakeMidiInputLike>;
  onstatechange: (() => void) | null;
}

export interface IInputService {
  readonly keyboardEnabled: boolean;
  init(): Promise<void>;
  dispose(): void;
  getConnectedMidiDevices(): MidiDeviceInfo[];
  onMidiDevicesChange(listener: (devices: MidiDeviceInfo[]) => void): () => void;
  onNoteOn(listener: (event: NoteInputEvent) => void): () => void;
  onNoteOff(listener: (event: NoteOffInputEvent) => void): () => void;
  onShortcut(listener: (action: TrainingShortcutAction) => void): () => void;
  isPianoKeyboardMapEnabled(): boolean;
  setPianoKeyboardMapEnabled(enabled: boolean): void;
}
