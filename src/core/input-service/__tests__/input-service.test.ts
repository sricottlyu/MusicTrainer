import { describe, expect, it, vi } from 'vitest';
import { createInputService, type FakeMidiAccessLike } from '../index';

describe('core/input-service 多通道输入总线', () => {
  it('解析 MIDI NoteOn 并将 0x90 velocity=0 正确归一化为 NoteOff (Review Focus #2)', async () => {
    const listeners: Array<(e: { data: Uint8Array }) => void> = [];
    const fakeInput = {
      id: 'midi-1',
      name: 'Yamaha P-125',
      state: 'connected' as const,
      addEventListener: (_type: string, fn: (e: { data: Uint8Array }) => void) => {
        listeners.push(fn);
      },
      removeEventListener: vi.fn(),
    };

    const fakeMidi: FakeMidiAccessLike = {
      inputs: new Map([['midi-1', fakeInput]]),
      onstatechange: null,
    };

    const service = createInputService({
      midiAccessProvider: async () => fakeMidi,
    });
    await service.init();

    expect(service.getConnectedMidiDevices()).toEqual([{ id: 'midi-1', name: 'Yamaha P-125' }]);

    const onEvents: number[] = [];
    const offEvents: number[] = [];
    service.onNoteOn((ev) => onEvents.push(ev.midi));
    service.onNoteOff((ev) => offEvents.push(ev.midi));

    // 按下 C4 (0x90, 60, velocity 100)
    listeners[0]({ data: new Uint8Array([0x90, 60, 100]) });
    expect(onEvents).toEqual([60]);

    // Review Focus #2：真实电钢琴常见的 0x90 + velocity 0 松键信号必须转为 noteOff
    listeners[0]({ data: new Uint8Array([0x90, 60, 0]) });
    expect(offEvents).toEqual([60]);

    // 标准 0x80 松键信号
    listeners[0]({ data: new Uint8Array([0x80, 64, 64]) });
    expect(offEvents).toEqual([60, 64]);

    service.dispose();
  });

  it('支持电脑键盘训练快捷键与虚拟琴键映射，并在聚焦输入框时自动静默避让', () => {
    const service = createInputService({
      midiAccessProvider: async () => null,
    });

    const shortcuts: string[] = [];
    const noteOns: number[] = [];
    service.onShortcut((action) => {
      shortcuts.push(action.type === 'option' ? `opt:${action.index}` : action.type);
    });
    service.onNoteOn((ev) => noteOns.push(ev.midi));

    // 默认未开启虚拟琴键时，Space / R / Enter / 数字键触发训练流快捷键
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' }));
    expect(shortcuts).toEqual(['replay', 'reference', 'opt:1']);

    // 开启虚拟琴键后，A 键触发 C4 (midi 60)，且忽略长按 repeat
    service.setPianoKeyboardMapEnabled(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', repeat: false }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', repeat: true }));
    expect(noteOns).toEqual([60]);

    // 当焦点在 input 输入框内时，按键不应误触快捷键或琴键
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    expect(noteOns).toEqual([60]);
    expect(shortcuts).toEqual(['replay', 'reference', 'opt:1']);

    document.body.removeChild(input);
    service.dispose();
  });

  it('enableKeyboard=false 时不绑定任何电脑键盘监听器且 init() 严格幂等', async () => {
    const midiProvider = vi.fn(async () => null);
    const service = createInputService({
      enableKeyboard: false,
      midiAccessProvider: midiProvider,
    });

    expect(service.keyboardEnabled).toBe(false);
    await service.init();
    await service.init();
    expect(midiProvider).toHaveBeenCalledTimes(1);

    const shortcuts: string[] = [];
    const notes: number[] = [];
    service.onShortcut((a) => shortcuts.push(a.type));
    service.onNoteOn((e) => notes.push(e.midi));

    service.setPianoKeyboardMapEnabled(true);
    expect(service.isPianoKeyboardMapEnabled()).toBe(false);

    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }));
    expect(shortcuts).toEqual([]);
    expect(notes).toEqual([]);

    service.dispose();
  });
});
