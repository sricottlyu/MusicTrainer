import React, { useEffect, useRef, useState } from 'react';
import {
  Accidental,
  Formatter,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  Voice,
} from 'vexflow';
import {
  createSpelledNote,
  formatSpelledNote,
  getKeySignatureStepAlters,
  getRequiredAccidentalForKey,
  KEY_SIGNATURE_SPECS,
  NOTE_STEPS,
  type SpelledNote,
} from '../music-theory';
import type { StaffClefMode, StaffNoteItem, WidgetHighlightStatus } from './types';

export interface StaffWidgetProps {
  clef?: StaffClefMode;
  keyId?: string;
  notes: readonly StaffNoteItem[];
  renderAsChord?: boolean;
  interactive?: boolean;
  /** 紧凑模式（用于手机竖屏/横屏等受限高度场景，通过 SVG viewBox 等比缩放并杜绝裁切） */
  compact?: boolean;
  onStaffNoteClick?: (note: SpelledNote) => void;
  className?: string;
}

const STATUS_COLOR_MAP: Readonly<Record<WidgetHighlightStatus, string>> = {
  default: '#1e293b',
  reference: '#2563eb',
  selected: '#d97706',
  correct: '#16a34a',
  wrong: '#dc2626',
  active: '#7c3aed',
};

/**
 * 将鼠标点击在五线谱上的半线位置 (line: 0 为顶线, 4 为底线, 每 0.5 为一个音级) 反算为当前谱号与调号下的 SpelledNote
 */
function linePositionToSpelledNote(
  halfLineRounded: number,
  effectiveClef: 'treble' | 'treble_8vb' | 'bass',
  keyId: string
): SpelledNote {
  // 高音谱表顶线 (line = 0) 为 F5 (绝对音级索引 = 5 * 7 + 3 = 38)
  // 低音谱表顶线 (line = 0) 为 A3 (绝对音级索引 = 3 * 7 + 5 = 26)
  // 吉他 treble_8vb 谱面顶线书写为 F5，实际发声低八度 F4 (4 * 7 + 3 = 31)
  const topLineDiatonicIndex =
    effectiveClef === 'bass' ? 26 : effectiveClef === 'treble_8vb' ? 31 : 38;

  const stepsFromTop = Math.round(halfLineRounded * 2);
  const targetDiatonicIndex = topLineDiatonicIndex - stepsFromTop;
  const octave = Math.floor(targetDiatonicIndex / 7);
  const stepIdx = ((targetDiatonicIndex % 7) + 7) % 7;
  const step = NOTE_STEPS[stepIdx];
  const alters = getKeySignatureStepAlters(keyId);
  return createSpelledNote(step, alters[step], octave);
}

/**
 * 基于 VexFlow 4 的可自适应缩放矢量五线谱积木组件（React.memo 减少高频按键重绘）
 * 完全不耦合任何音频或全局状态，可放置于任意尺寸容器中
 */
const StaffWidgetInner: React.FC<StaffWidgetProps> = ({
  clef = 'treble',
  keyId = 'C_major',
  notes,
  renderAsChord = true,
  interactive = false,
  compact = false,
  onStaffNoteClick,
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const staveMetricsRef = useRef<{
    trebleTopY: number;
    trebleSpacing: number;
    bassTopY: number | null;
    bassSpacing: number;
  }>({
    trebleTopY: 42,
    trebleSpacing: 10,
    bassTopY: null,
    bassSpacing: 10,
  });

  const [containerWidth, setContainerWidth] = useState<number>(360);
  const [hoverPreview, setHoverPreview] = useState<{ y: number; label: string; isTouch: boolean } | null>(null);
  const touchDraggingRef = useRef(false);

  const baseSvgHeight = clef === 'grand' ? 245 : 148;
  const displayHeight = compact ? (clef === 'grand' ? 178 : 112) : baseSvgHeight;
  const scaleY = displayHeight / baseSvgHeight;

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const measure = () => {
      const rawW = el.clientWidth;
      if (rawW > 120) {
        const viewportCap =
          typeof window !== 'undefined' && window.innerWidth > 0
            ? Math.max(240, window.innerWidth - 20)
            : rawW;
        const clamped = Math.min(rawW, viewportCap);
        setContainerWidth((prev) => (Math.abs(prev - clamped) < 1 ? prev : clamped));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;
    container.innerHTML = '';

    const width = Math.max(260, containerWidth);
    const renderer = new Renderer(container, Renderer.Backends.SVG);
    renderer.resize(width, baseSvgHeight);
    const svgEl = container.querySelector('svg');
    if (svgEl) {
      svgEl.setAttribute('viewBox', `0 0 ${width} ${baseSvgHeight}`);
      svgEl.setAttribute('preserveAspectRatio', 'xMinYMid meet');
      svgEl.style.width = '100%';
      svgEl.style.height = '100%';
      svgEl.style.display = 'block';
    }
    const context = renderer.getContext();

    const keySpec = KEY_SIGNATURE_SPECS[keyId] ?? KEY_SIGNATURE_SPECS.C_major;

    const buildVoiceNotes = (
      items: readonly StaffNoteItem[],
      targetClef: 'treble' | 'bass',
      writtenOctaveShift = 0
    ): StaveNote[] => {
      if (items.length === 0) return [];

      if (renderAsChord) {
        const sorted = [...items].sort((a, b) => a.note.midi - b.note.midi);
        const keys = sorted.map(
          (item) => `${item.note.step.toLowerCase()}/${item.note.octave + writtenOctaveShift}`
        );
        const sn = new StaveNote({
          clef: targetClef,
          keys,
          duration: 'w',
          auto_stem: true,
        });

        sorted.forEach((item, idx) => {
          const acc = getRequiredAccidentalForKey(item.note, keySpec.id);
          if (acc) {
            sn.addModifier(new Accidental(acc), idx);
          }
          const color = STATUS_COLOR_MAP[item.status ?? 'default'];
          sn.setKeyStyle(idx, { fillStyle: color, strokeStyle: color });
        });
        return [sn];
      }

      return items.map((item) => {
        const sn = new StaveNote({
          clef: targetClef,
          keys: [`${item.note.step.toLowerCase()}/${item.note.octave + writtenOctaveShift}`],
          duration: 'q',
          auto_stem: true,
        });
        const acc = getRequiredAccidentalForKey(item.note, keySpec.id);
        if (acc) {
          sn.addModifier(new Accidental(acc), 0);
        }
        const color = STATUS_COLOR_MAP[item.status ?? 'default'];
        sn.setStyle({ fillStyle: color, strokeStyle: color });
        return sn;
      });
    };

    if (clef === 'grand') {
      const staveX = 24;
      const staveW = width - 44;
      const trebleStave = new Stave(staveX, 18, staveW);
      trebleStave.addClef('treble').addKeySignature(keySpec.vexFlowKey);
      trebleStave.setContext(context).draw();

      const bassStave = new Stave(staveX, 122, staveW);
      bassStave.addClef('bass').addKeySignature(keySpec.vexFlowKey);
      bassStave.setContext(context).draw();

      new StaveConnector(trebleStave, bassStave)
        .setType(StaveConnector.type.BRACE)
        .setContext(context)
        .draw();
      new StaveConnector(trebleStave, bassStave)
        .setType(StaveConnector.type.SINGLE_LEFT)
        .setContext(context)
        .draw();
      new StaveConnector(trebleStave, bassStave)
        .setType(StaveConnector.type.SINGLE_RIGHT)
        .setContext(context)
        .draw();

      staveMetricsRef.current = {
        trebleTopY: trebleStave.getYForLine(0),
        trebleSpacing: trebleStave.getSpacingBetweenLines(),
        bassTopY: bassStave.getYForLine(0),
        bassSpacing: bassStave.getSpacingBetweenLines(),
      };

      const trebleItems = notes.filter((n) => n.note.midi >= 60);
      const bassItems = notes.filter((n) => n.note.midi < 60);

      const drawSingleVoice = (stave: Stave, items: StaffNoteItem[], targetClef: 'treble' | 'bass') => {
        const vNotes = buildVoiceNotes(items, targetClef, 0);
        if (vNotes.length === 0) return;
        const voice = new Voice({
          num_beats: renderAsChord ? 4 : vNotes.length,
          beat_value: 4,
        }).setStrict(false);
        voice.addTickables(vNotes);
        new Formatter().joinVoices([voice]).format([voice], Math.max(80, staveW - 90));
        voice.draw(context, stave);
      };

      drawSingleVoice(trebleStave, trebleItems, 'treble');
      drawSingleVoice(bassStave, bassItems, 'bass');
    } else {
      const staveX = 16;
      const staveW = width - 32;
      const stave = new Stave(staveX, 34, staveW);

      if (clef === 'treble_8vb') {
        stave.addClef('treble', 'default', '8vb');
      } else {
        stave.addClef(clef);
      }
      stave.addKeySignature(keySpec.vexFlowKey);
      stave.setContext(context).draw();

      staveMetricsRef.current = {
        trebleTopY: stave.getYForLine(0),
        trebleSpacing: stave.getSpacingBetweenLines(),
        bassTopY: null,
        bassSpacing: 10,
      };

      const targetVexClef = clef === 'bass' ? 'bass' : 'treble';
      const octaveShift = clef === 'treble_8vb' ? 1 : 0;
      const vNotes = buildVoiceNotes(notes, targetVexClef, octaveShift);

      if (vNotes.length > 0) {
        const voice = new Voice({
          num_beats: renderAsChord ? 4 : vNotes.length,
          beat_value: 4,
        }).setStrict(false);
        voice.addTickables(vNotes);
        new Formatter().joinVoices([voice]).format([voice], Math.max(80, staveW - 85));
        voice.draw(context, stave);
      }
    }
  }, [clef, keyId, notes, renderAsChord, containerWidth, baseSvgHeight]);

  const resolveNoteFromClientY = (clientY: number, rectTop: number): { note: SpelledNote; snappedY: number } => {
    const localY = (clientY - rectTop) / scaleY;
    const m = staveMetricsRef.current;

    if (clef === 'grand' && m.bassTopY !== null && localY > (m.trebleTopY + 4 * m.trebleSpacing + m.bassTopY) / 2) {
      const rawLine = (localY - m.bassTopY) / m.bassSpacing;
      const halfRounded = Math.max(-2.5, Math.min(6.5, Math.round(rawLine * 2) / 2));
      return {
        note: linePositionToSpelledNote(halfRounded, 'bass', keyId),
        snappedY: (m.bassTopY + halfRounded * m.bassSpacing) * scaleY,
      };
    }

    const rawLine = (localY - m.trebleTopY) / m.trebleSpacing;
    const halfRounded = Math.max(-3, Math.min(7, Math.round(rawLine * 2) / 2));
    const effectiveClef = clef === 'bass' ? 'bass' : clef === 'treble_8vb' ? 'treble_8vb' : 'treble';
    return {
      note: linePositionToSpelledNote(halfRounded, effectiveClef, keyId),
      snappedY: (m.trebleTopY + halfRounded * m.trebleSpacing) * scaleY,
    };
  };

  return (
    <div
      className={`mt-staff-card ${compact ? 'is-compact' : ''} ${className}`.trim()}
      style={{ height: `${displayHeight}px` }}
      data-testid="staff-widget"
    >
      <div ref={hostRef} className="mt-staff-svg-host" />
      {interactive && (
        <div
          data-testid="staff-interactive-hitarea"
          className="mt-staff-hitarea"
          onPointerDown={(e) => {
            if (e.pointerType !== 'touch') return;
            touchDraggingRef.current = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // 忽略不支持 pointer capture 的测试环境
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const { note, snappedY } = resolveNoteFromClientY(e.clientY, rect.top);
            setHoverPreview({ y: snappedY, label: formatSpelledNote(note, true), isTouch: true });
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'touch' && !touchDraggingRef.current) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const { note, snappedY } = resolveNoteFromClientY(e.clientY, rect.top);
            setHoverPreview({
              y: snappedY,
              label: formatSpelledNote(note, true),
              isTouch: e.pointerType === 'touch',
            });
          }}
          onPointerLeave={() => {
            if (!touchDraggingRef.current) setHoverPreview(null);
          }}
          onPointerCancel={() => {
            touchDraggingRef.current = false;
            setHoverPreview(null);
          }}
          onPointerUp={(e) => {
            if (e.pointerType !== 'touch' || !touchDraggingRef.current) return;
            touchDraggingRef.current = false;
            setHoverPreview(null);
            if (!onStaffNoteClick) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const { note } = resolveNoteFromClientY(e.clientY, rect.top);
            onStaffNoteClick(note);
          }}
          onClick={(e) => {
            // 触屏落音已在 pointerUp 精确处理，避免重复触发
            if (
              (e.nativeEvent as PointerEvent).pointerType === 'touch' ||
              !onStaffNoteClick
            ) {
              return;
            }
            const rect = e.currentTarget.getBoundingClientRect();
            const { note } = resolveNoteFromClientY(e.clientY, rect.top);
            onStaffNoteClick(note);
          }}
        >
          {hoverPreview && (
            <div className="mt-staff-ghost-note" style={{ top: `${hoverPreview.y}px` }}>
              <span className="mt-staff-ghost-head" />
              <span
                className={`mt-staff-ghost-tag ${hoverPreview.isTouch ? 'is-touch-offset' : ''}`}
              >
                {hoverPreview.label}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const StaffWidget = React.memo(StaffWidgetInner);
