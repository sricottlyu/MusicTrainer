import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatSpelledNote,
  getSolfegeLabel,
  isBlackKeyMidi,
  KEY_SIGNATURE_SPECS,
  midiToDefaultSpelledNote,
} from '../music-theory';
import { InstrumentScrollMinimap } from './InstrumentScrollMinimap';
import type { PitchLabelMode, WidgetHighlightStatus } from './types';
import { useScrollEdgeFade } from './useScrollEdgeFade';
import { useTouchSafePress } from './useTouchSafePress';

export interface PianoRollWindowProps {
  minMidi?: number; // 默认 21 (A0)
  maxMidi?: number; // 默认 108 (C8)
  initialCenterMidi?: number; // 默认 64 (E4)
  labelMode?: PitchLabelMode;
  keyId?: string;
  highlights?: Readonly<Record<number, WidgetHighlightStatus>>;
  activeMidis?: ReadonlySet<number>;
  isTouchPrimary?: boolean;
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
 * 88 键可横向平滑滑动、两端边缘自适应透明渐变、支持触屏多指防误触与全景滑轨定位的钢琴窗组件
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
  isTouchPrimary = false,
  onNoteDown,
  onNoteUp,
  className = '',
}) => {
  const [pressedMidis, setPressedMidis] = useState<Set<number>>(() => new Set());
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

  const {
    viewportRef,
    fadeState,
    maskClass,
    scrollMetrics,
    updateEdgeFade,
    scrollToPixel,
    scrollToRatio,
    handleWheelScroll,
  } = useScrollEdgeFade<HTMLDivElement>([minMidi, maxMidi]);

  const scrollToMidi = useCallback(
    (targetMidi: number, smooth = false) => {
      const el = viewportRef.current;
      if (!el) return;
      const centerX = layout.midiXCenter.get(targetMidi) ?? layout.totalWidth / 2;
      const targetLeft = Math.max(0, centerX - el.clientWidth / 2);
      scrollToPixel(targetLeft, smooth);
    },
    [layout, viewportRef, scrollToPixel]
  );

  useEffect(() => {
    scrollToMidi(initialCenterMidi, false);
  }, [initialCenterMidi, scrollToMidi]);

  const pressHandlers = useTouchSafePress<number>({
    onPressStart: (midi) => {
      setPressedMidis((prev) => {
        if (prev.has(midi)) return prev;
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
      onNoteDown?.(midi);
    },
    onPressEnd: (midi) => {
      setPressedMidis((prev) => {
        if (!prev.has(midi)) return prev;
        const next = new Set(prev);
        next.delete(midi);
        return next;
      });
      onNoteUp?.(midi);
    },
  });

  const renderKeyLabel = (midi: number): string => {
    if (labelMode === 'hidden') return '';
    if (labelMode === 'solfege') {
      return getSolfegeLabel(midi, keyId);
    }
    return formatSpelledNote(midiToDefaultSpelledNote(midi, preferFlats));
  };

  const renderKey = (midi: number, left: number, kind: 'white' | 'black') => {
    const status = highlights[midi] ?? 'default';
    const isPressed = pressedMidis.has(midi) || (activeMidis?.has(midi) ?? false);
    const width = kind === 'white' ? WHITE_KEY_WIDTH : BLACK_KEY_WIDTH;

    return (
      <button
        key={midi}
        type="button"
        data-testid={`piano-key-${midi}`}
        style={{ left: `${left}px`, width: `${width}px` }}
        className={`mt-piano-key mt-piano-${kind} status-${status} ${
          isPressed ? 'is-pressed' : ''
        }`.trim()}
        onPointerDown={(e) => pressHandlers.handlePointerDown(midi, e)}
        onPointerMove={(e) => pressHandlers.handlePointerMove(midi, e)}
        onPointerUp={(e) => pressHandlers.handlePointerUp(midi, e)}
        onPointerLeave={(e) => pressHandlers.handlePointerLeave(midi, e)}
        onPointerCancel={(e) => pressHandlers.handlePointerCancel(midi, e)}
      >
        <span className="mt-piano-key-label">{renderKeyLabel(midi)}</span>
      </button>
    );
  };

  const startLabel = formatSpelledNote(midiToDefaultSpelledNote(minMidi, preferFlats));
  const endLabel = formatSpelledNote(midiToDefaultSpelledNote(maxMidi, preferFlats));

  return (
    <div className={`mt-instrument-shell ${isTouchPrimary ? 'is-touch' : ''} ${className}`.trim()}>
      <div className="mt-instrument-nav">
        <span className="mt-instrument-hint">
          {isTouchPrimary ? '拖动滑轨或滑动琴键切换八度：' : '滚轮或滑动切换八度：'}
        </span>
        <div className="mt-octave-jumps">
          {OCTAVE_JUMP_MIDIS.map((item) => (
            <button
              key={item.midi}
              type="button"
              className="mt-mini-jump-btn"
              onClick={() => scrollToMidi(item.midi, true)}
            >
              {isTouchPrimary ? item.label.replace(' (中央C)', '') : item.label}
            </button>
          ))}
        </div>
      </div>

      <InstrumentScrollMinimap
        metrics={scrollMetrics}
        startLabel={startLabel}
        endLabel={endLabel}
        ariaLabel="钢琴音域定位滑轨"
        testId="piano-scroll-minimap"
        onSeekRatio={scrollToRatio}
      />

      <div
        ref={viewportRef}
        data-testid="piano-scroll-viewport"
        data-fade-left={String(fadeState.left)}
        data-fade-right={String(fadeState.right)}
        className={`mt-piano-viewport ${maskClass}`}
        onScroll={updateEdgeFade}
        onWheel={isTouchPrimary ? undefined : handleWheelScroll}
      >
        <div className="mt-piano-stage" style={{ width: `${layout.totalWidth}px` }}>
          {layout.whiteKeys.map(({ midi, left }) => renderKey(midi, left, 'white'))}
          {layout.blackKeys.map(({ midi, left }) => renderKey(midi, left, 'black'))}
        </div>
      </div>
    </div>
  );
};
