import type {
  FakeMidiAccessLike,
  FakeMidiInputLike,
  IInputService,
  MidiDeviceInfo,
  NoteInputEvent,
  NoteOffInputEvent,
  TrainingShortcutAction,
} from './types';

/**
 * 电脑键盘虚拟琴键映射（A 行对应白键、W/E/T/Y/U 对应黑键，覆盖 C4 ~ E5）
 */
const KEY_CODE_TO_MIDI: Readonly<Record<string, number>> = {
  KeyA: 60, // C4
  KeyW: 61, // C#4
  KeyS: 62, // D4
  KeyE: 63, // D#4
  KeyD: 64, // E4
  KeyF: 65, // F4
  KeyT: 66, // F#4
  KeyG: 67, // G4
  KeyY: 68, // G#4
  KeyH: 69, // A4
  KeyU: 70, // A#4
  KeyJ: 71, // B4
  KeyK: 72, // C5
  KeyO: 73, // C#5
  KeyL: 74, // D5
  KeyP: 75, // D#5
  Semicolon: 76, // E5
};

/** 选项快捷键（1~9, 0, -, = 对应前 12 个选项按钮） */
const OPTION_HOTKEY_CODES: readonly string[] = [
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'Digit0',
  'Minus',
  'Equal',
];

function isEditableElementFocused(doc: Document | undefined): boolean {
  const active = doc?.activeElement;
  if (!active) return false;
  const tag = active.tagName.toUpperCase();
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    (active as HTMLElement).isContentEditable === true
  );
}

export interface CreateInputServiceOptions {
  midiAccessProvider?: () => Promise<FakeMidiAccessLike | null>;
  targetWindow?: Window;
  /** 是否挂载电脑键盘快捷键与虚拟琴键监听（Android 触屏端传 false，避免冗余监听器） */
  enableKeyboard?: boolean;
}

/**
 * 创建与界面解耦的 MIDI 硬件 + 电脑键盘统一输入总线
 */
export function createInputService(options: CreateInputServiceOptions = {}): IInputService {
  const enableKeyboard = options.enableKeyboard ?? true;
  const win = options.targetWindow ?? (typeof window !== 'undefined' ? window : undefined);
  const noteOnListeners = new Set<(event: NoteInputEvent) => void>();
  const noteOffListeners = new Set<(event: NoteOffInputEvent) => void>();
  const deviceListeners = new Set<(devices: MidiDeviceInfo[]) => void>();
  const shortcutListeners = new Set<(action: TrainingShortcutAction) => void>();

  let pianoKeyboardEnabled = false;
  let midiAccess: FakeMidiAccessLike | null = null;
  let initPromise: Promise<void> | null = null;
  const boundInputs = new Map<string, { input: FakeMidiInputLike; handler: (ev: { data: Uint8Array }) => void }>();
  const heldKeyboardMidis = new Set<number>();

  const defaultMidiProvider = async (): Promise<FakeMidiAccessLike | null> => {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      return null;
    }
    try {
      const access = await navigator.requestMIDIAccess({ sysex: false });
      return access as unknown as FakeMidiAccessLike;
    } catch {
      return null;
    }
  };

  function emitNoteOn(event: NoteInputEvent): void {
    for (const fn of noteOnListeners) fn(event);
  }

  function emitNoteOff(event: NoteOffInputEvent): void {
    for (const fn of noteOffListeners) fn(event);
  }

  function emitShortcut(action: TrainingShortcutAction): void {
    for (const fn of shortcutListeners) fn(action);
  }

  function getConnectedDevicesInternal(): MidiDeviceInfo[] {
    if (!midiAccess) return [];
    const list: MidiDeviceInfo[] = [];
    for (const input of midiAccess.inputs.values()) {
      if (!input.state || input.state === 'connected') {
        list.push({
          id: input.id,
          name: input.name || `MIDI 设备 (${input.id})`,
        });
      }
    }
    return list;
  }

  function syncMidiInputs(): void {
    if (!midiAccess) return;

    // 清理已断开的设备监听
    for (const [id, entry] of boundInputs.entries()) {
      const current = midiAccess.inputs.get(id);
      if (!current || (current.state && current.state !== 'connected')) {
        entry.input.removeEventListener('midimessage', entry.handler);
        boundInputs.delete(id);
      }
    }

    // 挂载新连接的 MIDI 键盘
    for (const [id, input] of midiAccess.inputs.entries()) {
      if (boundInputs.has(id)) continue;
      if (input.state && input.state !== 'connected') continue;

      const handler = (ev: { data: Uint8Array }) => {
        if (!ev.data || ev.data.length < 2) return;
        const statusCmd = ev.data[0] & 0xf0;
        const midi = ev.data[1];
        const rawVelocity = ev.data.length >= 3 ? ev.data[2] : 0;

        // 0x90 且 velocity > 0 为按下；0x90 velocity === 0 或 0x80 统一归一化为松键
        if (statusCmd === 0x90 && rawVelocity > 0) {
          emitNoteOn({
            midi,
            velocity: Math.min(1, Math.max(0.05, rawVelocity / 127)),
            source: 'midi',
            timestamp: Date.now(),
          });
        } else if (statusCmd === 0x80 || (statusCmd === 0x90 && rawVelocity === 0)) {
          emitNoteOff({ midi, source: 'midi' });
        }
      };

      input.addEventListener('midimessage', handler);
      boundInputs.set(id, { input, handler });
    }

    const snapshot = getConnectedDevicesInternal();
    for (const fn of deviceListeners) fn(snapshot);
  }

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (isEditableElementFocused(win?.document)) return;

    // 若开启虚拟琴键映射且命中琴键码，优先作为音符输入（过滤长按自动连发）
    if (pianoKeyboardEnabled && KEY_CODE_TO_MIDI[e.code] !== undefined) {
      e.preventDefault();
      if (e.repeat) return;
      const midi = KEY_CODE_TO_MIDI[e.code];
      heldKeyboardMidis.add(midi);
      emitNoteOn({
        midi,
        velocity: 0.85,
        source: 'keyboard',
        timestamp: Date.now(),
      });
      return;
    }

    if (e.repeat) return;

    if (e.code === 'Space') {
      e.preventDefault();
      emitShortcut({ type: 'replay' });
      return;
    }
    if (e.code === 'KeyR') {
      e.preventDefault();
      emitShortcut({ type: 'reference' });
      return;
    }
    if (e.code === 'Enter') {
      e.preventDefault();
      emitShortcut({ type: 'next' });
      return;
    }

    const optIdx = OPTION_HOTKEY_CODES.indexOf(e.code);
    if (optIdx !== -1) {
      e.preventDefault();
      emitShortcut({ type: 'option', index: optIdx });
    }
  };

  const handleKeyUp = (e: KeyboardEvent): void => {
    if (!pianoKeyboardEnabled) return;
    const midi = KEY_CODE_TO_MIDI[e.code];
    if (midi !== undefined && heldKeyboardMidis.has(midi)) {
      heldKeyboardMidis.delete(midi);
      emitNoteOff({ midi, source: 'keyboard' });
    }
  };

  if (win && enableKeyboard) {
    win.addEventListener('keydown', handleKeyDown);
    win.addEventListener('keyup', handleKeyUp);
  }

  return {
    get keyboardEnabled(): boolean {
      return enableKeyboard;
    },

    async init(): Promise<void> {
      // 幂等初始化：避免插件重渲染或设置变更时重复请求 Web MIDI 权限
      if (initPromise) return initPromise;
      initPromise = (async () => {
        const provider = options.midiAccessProvider ?? defaultMidiProvider;
        midiAccess = await provider();
        if (midiAccess) {
          midiAccess.onstatechange = () => syncMidiInputs();
          syncMidiInputs();
        }
      })();
      return initPromise;
    },

    dispose(): void {
      initPromise = null;
      if (win && enableKeyboard) {
        win.removeEventListener('keydown', handleKeyDown);
        win.removeEventListener('keyup', handleKeyUp);
      }
      for (const { input, handler } of boundInputs.values()) {
        input.removeEventListener('midimessage', handler);
      }
      boundInputs.clear();
      if (midiAccess) {
        midiAccess.onstatechange = null;
        midiAccess = null;
      }
      noteOnListeners.clear();
      noteOffListeners.clear();
      deviceListeners.clear();
      shortcutListeners.clear();
      heldKeyboardMidis.clear();
    },

    getConnectedMidiDevices(): MidiDeviceInfo[] {
      return getConnectedDevicesInternal();
    },

    onMidiDevicesChange(listener: (devices: MidiDeviceInfo[]) => void): () => void {
      deviceListeners.add(listener);
      return () => deviceListeners.delete(listener);
    },

    onNoteOn(listener: (event: NoteInputEvent) => void): () => void {
      noteOnListeners.add(listener);
      return () => noteOnListeners.delete(listener);
    },

    onNoteOff(listener: (event: NoteOffInputEvent) => void): () => void {
      noteOffListeners.add(listener);
      return () => noteOffListeners.delete(listener);
    },

    onShortcut(listener: (action: TrainingShortcutAction) => void): () => void {
      shortcutListeners.add(listener);
      return () => shortcutListeners.delete(listener);
    },

    isPianoKeyboardMapEnabled(): boolean {
      return enableKeyboard && pianoKeyboardEnabled;
    },

    setPianoKeyboardMapEnabled(enabled: boolean): void {
      if (!enableKeyboard) {
        pianoKeyboardEnabled = false;
        return;
      }
      pianoKeyboardEnabled = enabled;
      if (!enabled) {
        for (const midi of heldKeyboardMidis) {
          emitNoteOff({ midi, source: 'keyboard' });
        }
        heldKeyboardMidis.clear();
      }
    },
  };
}
