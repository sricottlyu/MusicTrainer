import { useCallback, useEffect, useRef, useState } from 'react';
import type { IAudioEngine } from '../audio-engine';

/**
 * 通用乐器发声桥接 Hook
 * 统一管理每个 MIDI 音高的声部句柄（防止同键叠加旧声部）与当前按住键位集合，并在组件卸载时自动止音释放
 */
export function useInstrumentVoiceBridge(audio: IAudioEngine) {
  const [activeHeldMidis, setActiveHeldMidis] = useState<Set<number>>(() => new Set());
  const activeVoicesByMidiRef = useRef<Map<number, string>>(new Map());

  const triggerNoteDown = useCallback(
    (midi: number, velocity = 0.85) => {
      const voiceId = audio.playNote(midi, { velocity });
      const prevVoice = activeVoicesByMidiRef.current.get(midi);
      if (prevVoice) {
        audio.stopNote(prevVoice);
      }
      activeVoicesByMidiRef.current.set(midi, voiceId);

      setActiveHeldMidis((prev) => {
        if (prev.has(midi)) return prev;
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
    },
    [audio]
  );

  const triggerNoteUp = useCallback(
    (midi: number) => {
      const voiceId = activeVoicesByMidiRef.current.get(midi);
      if (voiceId) {
        audio.stopNote(voiceId);
        activeVoicesByMidiRef.current.delete(midi);
      }

      setActiveHeldMidis((prev) => {
        if (!prev.has(midi)) return prev;
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
    },
    [audio]
  );

  const releaseAllVoices = useCallback(() => {
    for (const voiceId of activeVoicesByMidiRef.current.values()) {
      audio.stopNote(voiceId);
    }
    activeVoicesByMidiRef.current.clear();
    setActiveHeldMidis((prev) => (prev.size === 0 ? prev : new Set()));
  }, [audio]);

  useEffect(() => {
    return () => {
      for (const voiceId of activeVoicesByMidiRef.current.values()) {
        audio.stopNote(voiceId);
      }
      activeVoicesByMidiRef.current.clear();
    };
  }, [audio]);

  return {
    activeHeldMidis,
    triggerNoteDown,
    triggerNoteUp,
    releaseAllVoices,
  };
}
