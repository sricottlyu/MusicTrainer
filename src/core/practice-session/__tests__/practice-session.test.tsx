import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { IAudioEngine } from '../../audio-engine';
import { createMemoryStorageAdapter } from '../../stats-adaptive';
import { useInstrumentVoiceBridge, useStreamingSettings } from '../index';

interface DemoNext {
  level: string;
}
interface DemoImm {
  showHint: boolean;
}

const DEFAULT_NEXT: DemoNext = { level: 'easy' };
const DEFAULT_IMM: DemoImm = { showHint: true };
const areEqual = (a: DemoNext, b: DemoNext) => a.level === b.level;

describe('core/practice-session 通用流式配置与乐器发声桥接 Hook', () => {
  it('useStreamingSettings 支持冷启动还原、双缓冲顺延生效及自动持久化', async () => {
    const storage = createMemoryStorageAdapter();
    await storage.writeJson('demo-plugin', 'nextSettings', { level: 'hard' });
    await storage.writeJson('demo-plugin', 'immediateSettings', { showHint: false });

    const onColdStart = vi.fn();
    const { result } = renderHook(() =>
      useStreamingSettings<DemoNext, DemoImm>({
        pluginId: 'demo-plugin',
        storage,
        defaultNext: DEFAULT_NEXT,
        defaultImmediate: DEFAULT_IMM,
        areNextEqual: areEqual,
        onColdStartNextHydrated: onColdStart,
      })
    );

    await waitFor(() => {
      expect(result.current.activeNext.level).toBe('hard');
    });
    expect(result.current.immediate.showHint).toBe(false);
    expect(result.current.hasPendingChanges).toBe(false);
    expect(onColdStart).toHaveBeenCalledWith({ level: 'hard' }, { showHint: false });

    act(() => {
      result.current.updateNext({ level: 'expert' });
    });
    expect(result.current.activeNext.level).toBe('hard');
    expect(result.current.pendingNext.level).toBe('expert');
    expect(result.current.hasPendingChanges).toBe(true);

    act(() => {
      const committed = result.current.commitPending();
      expect(committed.level).toBe('expert');
    });
    expect(result.current.hasPendingChanges).toBe(false);
    expect(await storage.readJson('demo-plugin', 'nextSettings')).toEqual({ level: 'expert' });
  });

  it('useInstrumentVoiceBridge 防同键叠加旧声部并在卸载时自动止音释放', () => {
    let counter = 0;
    const stopNote = vi.fn();
    const playNote = vi.fn(() => `voice_${++counter}`);
    const fakeAudio = { playNote, stopNote } as unknown as IAudioEngine;

    const { result, unmount } = renderHook(() => useInstrumentVoiceBridge(fakeAudio));

    act(() => {
      result.current.triggerNoteDown(60);
    });
    expect(result.current.activeHeldMidis.has(60)).toBe(true);

    // 同键再次触发时先停掉上一个 voice_1
    act(() => {
      result.current.triggerNoteDown(60);
    });
    expect(stopNote).toHaveBeenCalledWith('voice_1');

    act(() => {
      result.current.triggerNoteDown(64);
      result.current.triggerNoteUp(60);
    });
    expect(stopNote).toHaveBeenCalledWith('voice_2');
    expect(result.current.activeHeldMidis.has(60)).toBe(false);
    expect(result.current.activeHeldMidis.has(64)).toBe(true);

    // 卸载时自动释放仍按住的 MIDI 64 (voice_3)
    unmount();
    expect(stopNote).toHaveBeenCalledWith('voice_3');
  });
});
