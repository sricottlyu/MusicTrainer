import React, { useCallback, useState } from 'react';
import {
  formatSpelledNote,
  getSolfegeLabel,
  KEY_SIGNATURE_SPECS,
  midiToDefaultSpelledNote,
} from '../music-theory';
import { InstrumentScrollMinimap } from './InstrumentScrollMinimap';
import type { PitchLabelMode, WidgetHighlightStatus } from './types';
import { useScrollEdgeFade } from './useScrollEdgeFade';
import { useTouchSafePress } from './useTouchSafePress';

/** 标准电吉他 6 弦定音：索引 0 为最上方 1 弦高音 E4 (64)，索引 5 为最下方 6 弦低音 E2 (40) */
export const STANDARD_GUITAR_TUNING: readonly number[] = [64, 59, 55, 50, 45, 40];

const SINGLE_DOT_FRETS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE_DOT_FRETS = new Set([12]);
const FRET_WIDTH_PX = 58;
const OPEN_NUT_WIDTH_PX = 56;
const STRING_BADGE_WIDTH_PX = 44;

const FRET_JUMP_POSITIONS = [
  { id: '0-5', label: '0~5品', startFret: 0 },
  { id: '5-12', label: '5~12品', startFret: 5 },
  { id: '12-17', label: '12~17品', startFret: 12 },
  { id: '17-22', label: '17~22品', startFret: 17 },
];

export interface FretInteractionInfo {
  stringIndex: number; // 0 = 1弦(高音), 5 = 6弦(低音)
  fret: number; // 0 = 空弦, 1..22 = 品格
  midi: number;
}

export interface GuitarFretboardWindowProps {
  tuning?: readonly number[];
  maxFret?: number;
  showFretNumbers?: boolean;
  labelMode?: PitchLabelMode;
  keyId?: string;
  /** 按精确弦品键 "${stringIndex}:${fret}" 高亮 */
  cellHighlights?: Readonly<Record<string, WidgetHighlightStatus>>;
  /** 按物理 MIDI 音高同时高亮整个指板上的同音把位 */
  midiHighlights?: Readonly<Record<number, WidgetHighlightStatus>>;
  activeMidis?: ReadonlySet<number>;
  isTouchPrimary?: boolean;
  onFretDown?: (info: FretInteractionInfo) => void;
  onFretUp?: (info: FretInteractionInfo) => void;
  className?: string;
}

/**
 * 1 弦在上、6 弦在下、最左侧保留 0 品空弦列、支持平滑滑动、触屏防误触、把位跳转与边缘渐变遮罩的电吉他指板组件
 */
export const GuitarFretboardWindow: React.FC<GuitarFretboardWindowProps> = ({
  tuning = STANDARD_GUITAR_TUNING,
  maxFret = 22,
  showFretNumbers = true,
  labelMode = 'note-name',
  keyId = 'C_major',
  cellHighlights = {},
  midiHighlights = {},
  activeMidis,
  isTouchPrimary = false,
  onFretDown,
  onFretUp,
  className = '',
}) => {
  const [pressedCells, setPressedCells] = useState<Set<string>>(() => new Set());
  const preferFlats = (KEY_SIGNATURE_SPECS[keyId]?.fifths ?? 0) < 0;
  const frets = Array.from({ length: maxFret + 1 }, (_, i) => i);

  const {
    viewportRef,
    fadeState,
    maskClass,
    scrollMetrics,
    updateEdgeFade,
    scrollToPixel,
    scrollToRatio,
    handleWheelScroll,
  } = useScrollEdgeFade<HTMLDivElement>([maxFret]);

  const scrollToFret = useCallback(
    (startFret: number) => {
      if (startFret <= 0) {
        scrollToPixel(0, true);
        return;
      }
      const targetLeft = STRING_BADGE_WIDTH_PX + OPEN_NUT_WIDTH_PX + (startFret - 1) * FRET_WIDTH_PX;
      scrollToPixel(targetLeft, true);
    },
    [scrollToPixel]
  );

  const resolveInfoFromCellKey = useCallback(
    (cellKey: string): FretInteractionInfo => {
      const [sStr, fStr] = cellKey.split(':');
      const stringIndex = Number(sStr);
      const fret = Number(fStr);
      const openMidi = tuning[stringIndex] ?? 40;
      return { stringIndex, fret, midi: openMidi + fret };
    },
    [tuning]
  );

  const pressHandlers = useTouchSafePress<string>({
    onPressStart: (cellKey) => {
      setPressedCells((prev) => {
        if (prev.has(cellKey)) return prev;
        const next = new Set(prev);
        next.add(cellKey);
        return next;
      });
      onFretDown?.(resolveInfoFromCellKey(cellKey));
    },
    onPressEnd: (cellKey) => {
      setPressedCells((prev) => {
        if (!prev.has(cellKey)) return prev;
        const next = new Set(prev);
        next.delete(cellKey);
        return next;
      });
      onFretUp?.(resolveInfoFromCellKey(cellKey));
    },
  });

  const renderCellLabel = (midi: number, isHighlighted: boolean): string => {
    if (labelMode === 'hidden' && !isHighlighted) return '';
    if (labelMode === 'solfege') {
      return getSolfegeLabel(midi, keyId);
    }
    return formatSpelledNote(midiToDefaultSpelledNote(midi, preferFlats));
  };

  return (
    <div className={`mt-instrument-shell ${isTouchPrimary ? 'is-touch' : ''} ${className}`.trim()}>
      <div className="mt-instrument-nav">
        <span className="mt-instrument-hint">
          {isTouchPrimary ? '把位跳转或拖动滑轨：' : '把位跳转（或滚轮横滑）：'}
        </span>
        <div className="mt-octave-jumps">
          {FRET_JUMP_POSITIONS.filter((pos) => pos.startFret <= maxFret).map((pos) => (
            <button
              key={pos.id}
              type="button"
              data-testid={`fret-jump-${pos.id}`}
              className="mt-mini-jump-btn"
              onClick={() => scrollToFret(pos.startFret)}
            >
              {pos.label}
            </button>
          ))}
        </div>
      </div>

      <InstrumentScrollMinimap
        metrics={scrollMetrics}
        startLabel="0品"
        endLabel={`${maxFret}品`}
        ariaLabel="指板把位定位滑轨"
        testId="fretboard-scroll-minimap"
        onSeekRatio={scrollToRatio}
      />

      <div
        ref={viewportRef}
        data-testid="fretboard-scroll-viewport"
        data-fade-left={String(fadeState.left)}
        data-fade-right={String(fadeState.right)}
        className={`mt-fretboard-viewport ${maskClass}`}
        onScroll={updateEdgeFade}
        onWheel={isTouchPrimary ? undefined : handleWheelScroll}
      >
        <div className="mt-fretboard-board">
          {showFretNumbers && (
            <div className="mt-fret-numbers-row">
              <div className="mt-string-header-spacer">弦</div>
              {frets.map((fret) => (
                <div
                  key={fret}
                  data-testid={`fret-number-${fret}`}
                  className={`mt-fret-number-cell ${fret === 0 ? 'is-open-nut' : ''}`}
                >
                  {fret === 0 ? '0 (空)' : fret}
                </div>
              ))}
            </div>
          )}

          <div className="mt-fretboard-wood">
            {/* 品记圆点装饰层 */}
            <div className="mt-fret-inlay-layer" aria-hidden="true">
              <div className="mt-string-header-spacer" />
              {frets.map((fret) => (
                <div
                  key={fret}
                  className={`mt-fret-inlay-col ${fret === 0 ? 'is-open-nut' : ''}`}
                >
                  {SINGLE_DOT_FRETS.has(fret) && <span className="mt-inlay-dot" />}
                  {DOUBLE_DOT_FRETS.has(fret) && (
                    <div className="mt-inlay-double">
                      <span className="mt-inlay-dot" />
                      <span className="mt-inlay-dot" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* 6 根琴弦与品格交互网格：1 弦在上 (index 0) -> 6 弦在下 (index 5) */}
            {tuning.map((openMidi, stringIndex) => {
              const stringNumber = stringIndex + 1;
              const stringThicknessPx = 1.2 + stringIndex * 0.45;
              return (
                <div key={stringIndex} className="mt-fret-string-row">
                  <div className="mt-string-badge">{stringNumber}弦</div>
                  {frets.map((fret) => {
                    const midi = openMidi + fret;
                    const cellKey = `${stringIndex}:${fret}`;
                    const status: WidgetHighlightStatus =
                      cellHighlights[cellKey] ?? midiHighlights[midi] ?? 'default';
                    const isPressed =
                      pressedCells.has(cellKey) || (activeMidis?.has(midi) ?? false);
                    const isHighlighted = status !== 'default' || isPressed;
                    const labelText = renderCellLabel(
                      midi,
                      status === 'correct' || status === 'reference'
                    );

                    return (
                      <button
                        key={fret}
                        type="button"
                        data-testid={`fret-cell-${stringIndex}-${fret}`}
                        className={`mt-fret-cell ${fret === 0 ? 'is-open-nut' : ''} status-${status} ${
                          isPressed ? 'is-pressed' : ''
                        }`.trim()}
                        onPointerDown={(e) => pressHandlers.handlePointerDown(cellKey, e)}
                        onPointerMove={(e) => pressHandlers.handlePointerMove(cellKey, e)}
                        onPointerUp={(e) => pressHandlers.handlePointerUp(cellKey, e)}
                        onPointerLeave={(e) => pressHandlers.handlePointerLeave(cellKey, e)}
                        onPointerCancel={(e) => pressHandlers.handlePointerCancel(cellKey, e)}
                      >
                        <span
                          className="mt-string-wire"
                          style={{ height: `${stringThicknessPx}px` }}
                        />
                        {(labelText || isHighlighted) && (
                          <span className={`mt-fret-note-badge status-${status}`}>
                            {labelText || formatSpelledNote(midiToDefaultSpelledNote(midi, preferFlats))}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
