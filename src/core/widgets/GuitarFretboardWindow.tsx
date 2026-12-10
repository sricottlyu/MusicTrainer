import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatSpelledNote,
  getSolfegeLabel,
  KEY_SIGNATURE_SPECS,
  midiToDefaultSpelledNote,
} from '../music-theory';
import type { PitchLabelMode, WidgetHighlightStatus } from './types';

/** 标准电吉他 6 弦定音：索引 0 为最上方 1 弦高音 E4 (64)，索引 5 为最下方 6 弦低音 E2 (40) */
export const STANDARD_GUITAR_TUNING: readonly number[] = [64, 59, 55, 50, 45, 40];

const SINGLE_DOT_FRETS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE_DOT_FRETS = new Set([12]);

export interface FretInteractionInfo {
  stringIndex: number; // 0 = 1弦(高音), 5 = 6弦(低音)
  fret: number;        // 0 = 空弦, 1..22 = 品格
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
  onFretDown?: (info: FretInteractionInfo) => void;
  onFretUp?: (info: FretInteractionInfo) => void;
  className?: string;
}

/**
 * 1 弦在上、6 弦在下、最左侧保留 0 品空弦列、支持平滑滑动与边缘渐变遮罩的电吉他指板组件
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
  onFretDown,
  onFretUp,
  className = '',
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [pressedCell, setPressedCell] = useState<string | null>(null);
  const [fadeState, setFadeState] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: true,
  });

  const preferFlats = (KEY_SIGNATURE_SPECS[keyId]?.fifths ?? 0) < 0;
  const frets = Array.from({ length: maxFret + 1 }, (_, i) => i);

  const updateEdgeFade = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const left = el.scrollLeft > 2;
    const right = maxScroll > 2 && el.scrollLeft < maxScroll - 2;
    setFadeState((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    updateEdgeFade();
  }, [updateEdgeFade, maxFret]);

  const getMaskClass = () => {
    if (fadeState.left && fadeState.right) return 'mt-mask-both';
    if (fadeState.left) return 'mt-mask-left';
    if (fadeState.right) return 'mt-mask-right';
    return 'mt-mask-none';
  };

  const renderCellLabel = (midi: number, isHighlighted: boolean): string => {
    if (labelMode === 'hidden' && !isHighlighted) return '';
    if (labelMode === 'solfege') {
      return getSolfegeLabel(midi, keyId);
    }
    return formatSpelledNote(midiToDefaultSpelledNote(midi, preferFlats));
  };

  return (
    <div className={`mt-instrument-shell ${className}`.trim()}>
      <div
        ref={viewportRef}
        data-testid="fretboard-scroll-viewport"
        data-fade-left={String(fadeState.left)}
        data-fade-right={String(fadeState.right)}
        className={`mt-fretboard-viewport ${getMaskClass()}`}
        onScroll={updateEdgeFade}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
            updateEdgeFade();
          }
        }}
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
                      pressedCell === cellKey || (activeMidis?.has(midi) ?? false);
                    const isHighlighted = status !== 'default' || isPressed;
                    const labelText = renderCellLabel(midi, status === 'correct' || status === 'reference');

                    return (
                      <button
                        key={fret}
                        type="button"
                        data-testid={`fret-cell-${stringIndex}-${fret}`}
                        className={`mt-fret-cell ${fret === 0 ? 'is-open-nut' : ''} status-${status} ${
                          isPressed ? 'is-pressed' : ''
                        }`.trim()}
                        onPointerDown={() => {
                          setPressedCell(cellKey);
                          onFretDown?.({ stringIndex, fret, midi });
                        }}
                        onPointerUp={() => {
                          if (pressedCell === cellKey) setPressedCell(null);
                          onFretUp?.({ stringIndex, fret, midi });
                        }}
                        onPointerLeave={() => {
                          if (pressedCell === cellKey) {
                            setPressedCell(null);
                            onFretUp?.({ stringIndex, fret, midi });
                          }
                        }}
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
