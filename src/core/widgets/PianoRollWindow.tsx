import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatSpelledNote,
  getSolfegeLabel,
  isBlackKeyMidi,
  KEY_SIGNATURE_SPECS,
  midiToDefaultSpelledNote,
} from '../music-theory';
import type { PitchLabelMode, WidgetHighlightStatus } from './types';

export interface PianoRollWindowProps {
  minMidi?: number; // 默认 21 (A0)
  maxMidi?: number; // 默认 108 (C8)
  initialCenterMidi?: number; // 默认 64 (E4)
  labelMode?: PitchLabelMode;
  keyId?: string;
  highlights?: Readonly<Record<number, WidgetHighlightStatus>>;
  activeMidis?: ReadonlySet<number>;
  onNoteDown?: (midi: number) => void;
  onNoteUp?: (midi: number) => void;
  className?: string;
}

const WHITE_KEY_WIDTH = 44;
const BLACK_KEY_WIDTH = 28;
const OCTAVE_JUMP_MIDIS = [
  { label: 'C2', midi: 36 },
  { label: 'C3', midi: 48 },
  { label: 'C4 (中央C)', midi: 60 },
  { label: 'C5', midi: 72 },
  { label: 'C6', midi: 84 },
];

/**
 * 88 键可横向平滑滑动、两端边缘自适应透明渐变的钢琴窗组件
 * 完全通过 Props 与回调工作，零外部服务耦合
 */
export const PianoRollWindow: React.FC<PianoRollWindowProps> = ({
  minMidi = 21,
  maxMidi = 108,
  initialCenterMidi = 64,
  labelMode = 'note-name',
  keyId = 'C_major',
  highlights = {},
  activeMidis,
  onNoteDown,
  onNoteUp,
  className = '',
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [pressedMidis, setPressedMidis] = useState<Set<number>>(() => new Set());
  const [fadeState, setFadeState] = useState<{ left: boolean; right: boolean }>({
    left: true,
    right: true,
  });

  const preferFlats = (KEY_SIGNATURE_SPECS[keyId]?.fifths ?? 0) < 0;

  // 预计算 88 键几何横坐标布局
  const layout = useMemo(() => {
    const whiteKeys: Array<{ midi: number; left: number }> = [];
    const blackKeys: Array<{ midi: number; left: number }> = [];
    const midiXCenter = new Map<number, number>();

    let whiteIndex = 0;
    for (let m = minMidi; m <= maxMidi; m++) {
      if (!isBlackKeyMidi(m)) {
        const left = whiteIndex * WHITE_KEY_WIDTH;
        whiteKeys.push({ midi: m, left });
        midiXCenter.set(m, left + WHITE_KEY_WIDTH / 2);
        whiteIndex += 1;
      } else {
        const left = whiteIndex * WHITE_KEY_WIDTH - BLACK_KEY_WIDTH / 2;
        blackKeys.push({ midi: m, left });
        midiXCenter.set(m, left + BLACK_KEY_WIDTH / 2);
      }
    }

    return {
      whiteKeys,
      blackKeys,
      totalWidth: whiteIndex * WHITE_KEY_WIDTH,
      midiXCenter,
    };
  }, [minMidi, maxMidi]);

  const updateEdgeFade = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const left = el.scrollLeft > 2;
    const right = maxScroll > 2 && el.scrollLeft < maxScroll - 2;
    setFadeState((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  const scrollToMidi = useCallback(
    (targetMidi: number, smooth = false) => {
      const el = viewportRef.current;
      if (!el) return;
      const centerX = layout.midiXCenter.get(targetMidi) ?? layout.totalWidth / 2;
      const targetLeft = Math.max(0, centerX - el.clientWidth / 2);
      if (typeof el.scrollTo === 'function') {
        el.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
      } else {
        el.scrollLeft = targetLeft;
      }
      updateEdgeFade();
    },
    [layout, updateEdgeFade]
  );

  useEffect(() => {
    scrollToMidi(initialCenterMidi, false);
  }, [initialCenterMidi, scrollToMidi]);

  const renderKeyLabel = (midi: number): string => {
    if (labelMode === 'hidden') return '';
    if (labelMode === 'solfege') {
      return getSolfegeLabel(midi, keyId);
    }
    return formatSpelledNote(midiToDefaultSpelledNote(midi, preferFlats));
  };

  const handlePointerDown = (midi: number) => {
    setPressedMidis((prev) => {
      const next = new Set(prev);
      next.add(midi);
      return next;
    });
    onNoteDown?.(midi);
  };

  const handlePointerRelease = (midi: number) => {
    setPressedMidis((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
    onNoteUp?.(midi);
  };

  const getMaskClass = () => {
    if (fadeState.left && fadeState.right) return 'mt-mask-both';
    if (fadeState.left) return 'mt-mask-left';
    if (fadeState.right) return 'mt-mask-right';
    return 'mt-mask-none';
  };

  return (
    <div className={`mt-instrument-shell ${className}`.trim()}>
      <div className="mt-instrument-nav">
        <span className="mt-instrument-hint">滚轮或滑动切换八度：</span>
        <div className="mt-octave-jumps">
          {OCTAVE_JUMP_MIDIS.map((item) => (
            <button
              key={item.midi}
              type="button"
              className="mt-mini-jump-btn"
              onClick={() => scrollToMidi(item.midi, true)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={viewportRef}
        data-testid="piano-scroll-viewport"
        data-fade-left={String(fadeState.left)}
        data-fade-right={String(fadeState.right)}
        className={`mt-piano-viewport ${getMaskClass()}`}
        onScroll={updateEdgeFade}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
            updateEdgeFade();
          }
        }}
      >
        <div className="mt-piano-stage" style={{ width: `${layout.totalWidth}px` }}>
          {layout.whiteKeys.map(({ midi, left }) => {
            const status = highlights[midi] ?? 'default';
            const isPressed = pressedMidis.has(midi) || (activeMidis?.has(midi) ?? false);
            return (
              <button
                key={midi}
                type="button"
                data-testid={`piano-key-${midi}`}
                style={{ left: `${left}px`, width: `${WHITE_KEY_WIDTH}px` }}
                className={`mt-piano-key mt-piano-white status-${status} ${
                  isPressed ? 'is-pressed' : ''
                }`.trim()}
                onPointerDown={() => handlePointerDown(midi)}
                onPointerUp={() => handlePointerRelease(midi)}
                onPointerLeave={() => {
                  if (pressedMidis.has(midi)) handlePointerRelease(midi);
                }}
              >
                <span className="mt-piano-key-label">{renderKeyLabel(midi)}</span>
              </button>
            );
          })}

          {layout.blackKeys.map(({ midi, left }) => {
            const status = highlights[midi] ?? 'default';
            const isPressed = pressedMidis.has(midi) || (activeMidis?.has(midi) ?? false);
            return (
              <button
                key={midi}
                type="button"
                data-testid={`piano-key-${midi}`}
                style={{ left: `${left}px`, width: `${BLACK_KEY_WIDTH}px` }}
                className={`mt-piano-key mt-piano-black status-${status} ${
                  isPressed ? 'is-pressed' : ''
                }`.trim()}
                onPointerDown={() => handlePointerDown(midi)}
                onPointerUp={() => handlePointerRelease(midi)}
                onPointerLeave={() => {
                  if (pressedMidis.has(midi)) handlePointerRelease(midi);
                }}
              >
                <span className="mt-piano-key-label">{renderKeyLabel(midi)}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
