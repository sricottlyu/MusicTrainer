import * as fs from 'node:fs';
import * as path from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createSpelledNote } from '../../music-theory';
import {
  CompactSelect,
  GuitarFretboardWindow,
  InstrumentScrollMinimap,
  OptionGrid,
  PianoRollWindow,
  StaffWidget,
  ToggleChip,
} from '../index';

describe('core/widgets 四大布局解耦音乐视觉组件', () => {
  it('StaffWidget 支持大谱表 (grand) 与吉他低八度高音谱号 (treble_8vb) SVG 渲染及点击落音回调', () => {
    const onStaffClick = vi.fn();
    const { container, rerender } = render(
      <StaffWidget
        clef="grand"
        keyId="G_major"
        notes={[
          { note: createSpelledNote('E', 0, 3), status: 'reference' },
          { note: createSpelledNote('F', 1, 4), status: 'correct' },
        ]}
        interactive
        onStaffNoteClick={onStaffClick}
      />
    );

    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();

    // 切换为吉他 treble_8vb 谱号渲染低把位 E2 音符不报错
    rerender(
      <StaffWidget
        clef="treble_8vb"
        keyId="C_major"
        notes={[{ note: createSpelledNote('E', 0, 2), status: 'reference' }]}
        interactive
        onStaffNoteClick={onStaffClick}
      />
    );
    expect(container.querySelector('svg')).not.toBeNull();

    // 开启 interactive 时点击谱面触发计算出的 SpelledNote 回调
    const interactiveOverlay = screen.getByTestId('staff-interactive-hitarea');
    fireEvent.click(interactiveOverlay, { clientY: 70 });
    expect(onStaffClick).toHaveBeenCalledTimes(1);
    expect(typeof onStaffClick.mock.calls[0][0].midi).toBe('number');
  });

  it('PianoRollWindow 渲染完整 88 键，支持音名/唱名/隐藏切换、按键回调与左右尽头渐变遮罩自动收起', () => {
    const onDown = vi.fn();
    const onUp = vi.fn();
    const { rerender } = render(
      <PianoRollWindow
        labelMode="note-name"
        highlights={{ 60: 'reference', 64: 'correct' }}
        onNoteDown={onDown}
        onNoteUp={onUp}
      />
    );

    const allKeys = screen.getAllByTestId(/^piano-key-/);
    expect(allKeys).toHaveLength(88);

    const c4Key = screen.getByTestId('piano-key-60');
    expect(c4Key).toHaveTextContent('C4');
    expect(c4Key.className).toContain('status-reference');

    fireEvent.pointerDown(c4Key);
    expect(onDown).toHaveBeenCalledWith(60);
    fireEvent.pointerUp(c4Key);
    expect(onUp).toHaveBeenCalledWith(60);

    // 隐藏标签后键面不展示音名字样
    rerender(<PianoRollWindow labelMode="hidden" />);
    expect(screen.getByTestId('piano-key-60')).toHaveTextContent('');

    // 验证滚动视口在最左尽头 (scrollLeft = 0) 时左侧渐变遮罩自动收起
    const viewport = screen.getByTestId('piano-scroll-viewport');
    Object.defineProperty(viewport, 'scrollWidth', { value: 2000, configurable: true });
    Object.defineProperty(viewport, 'clientWidth', { value: 600, configurable: true });
    Object.defineProperty(viewport, 'scrollLeft', { value: 0, writable: true, configurable: true });
    fireEvent.scroll(viewport);
    expect(viewport).toHaveAttribute('data-fade-left', 'false');
    expect(viewport).toHaveAttribute('data-fade-right', 'true');

    // 滑到中间时两侧均开启渐变遮罩
    viewport.scrollLeft = 500;
    fireEvent.scroll(viewport);
    expect(viewport).toHaveAttribute('data-fade-left', 'true');
    expect(viewport).toHaveAttribute('data-fade-right', 'true');

    // 滑到最右尽头 (scrollLeft = 1400) 时右侧渐变遮罩自动收起
    viewport.scrollLeft = 1400;
    fireEvent.scroll(viewport);
    expect(viewport).toHaveAttribute('data-fade-left', 'true');
    expect(viewport).toHaveAttribute('data-fade-right', 'false');
  });

  it('GuitarFretboardWindow 采用 1 弦在上 6 弦在下，保留 0 品空弦交互列，支持品数显隐与全指板同音高亮', () => {
    const onFretDown = vi.fn();
    const { rerender } = render(
      <GuitarFretboardWindow
        showFretNumbers
        labelMode="note-name"
        midiHighlights={{ 64: 'correct' }}
        onFretDown={onFretDown}
      />
    );

    // 验证品数 0 ~ 22 可见
    expect(screen.getByTestId('fret-number-0')).toBeInTheDocument();
    expect(screen.getByTestId('fret-number-12')).toHaveTextContent('12');

    // 点击 6 弦（stringIndex=5）0 品空弦 -> 触发标准调弦最低音 E2 (midi = 40)
    const lowEOpen = screen.getByTestId('fret-cell-5-0');
    fireEvent.pointerDown(lowEOpen);
    expect(onFretDown).toHaveBeenCalledWith({ stringIndex: 5, fret: 0, midi: 40 });

    // midiHighlights 64 (E4) 应同时点亮 1 弦 0 品与 2 弦 5 品等多个同音高把位
    expect(screen.getByTestId('fret-cell-0-0').className).toContain('status-correct');
    expect(screen.getByTestId('fret-cell-1-5').className).toContain('status-correct');

    // 关闭品数显示后不再渲染品数标签栏
    rerender(<GuitarFretboardWindow showFretNumbers={false} labelMode="hidden" />);
    expect(screen.queryByTestId('fret-number-12')).toBeNull();
  });

  it('OptionGrid 渲染选项按钮、快捷键角标并对选中与对错状态着色', () => {
    const onSelect = vi.fn();
    render(
      <OptionGrid
        options={[
          { id: 'M3', label: '大三度', hotkey: '1', status: 'correct' },
          { id: 'm3', label: '小三度', hotkey: '2', status: 'wrong' },
        ]}
        onSelect={onSelect}
      />
    );

    const btn = screen.getByTestId('option-btn-M3');
    expect(btn).toHaveTextContent('大三度');
    expect(btn.className).toContain('status-correct');
    fireEvent.click(btn);
    expect(onSelect).toHaveBeenCalledWith('M3');
  });

  it('CompactSelect 与 ToggleChip 支持紧凑下拉选择及单键开关状态切换', () => {
    const onSelectChange = vi.fn();
    const onToggle = vi.fn();
    render(
      <div>
        <CompactSelect
          label="参考音"
          testId="ref-select"
          value="none"
          options={[
            { value: 'cadence', label: 'I-IV-V-I 走向' },
            { value: 'none', label: '关闭' },
          ]}
          onChange={onSelectChange}
        />
        <ToggleChip
          label="答对自动下一题"
          testId="auto-next-chip"
          checked={true}
          onChange={onToggle}
        />
      </div>
    );

    const selectEl = screen.getByTestId('ref-select') as HTMLSelectElement;
    expect(selectEl.value).toBe('none');
    expect(screen.getByRole('option', { name: '关闭' })).toBeInTheDocument();
    fireEvent.change(selectEl, { target: { value: 'cadence' } });
    expect(onSelectChange).toHaveBeenCalledWith('cadence');

    const chipEl = screen.getByTestId('auto-next-chip');
    expect(chipEl).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(chipEl);
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it('OptionGrid 支持 showHotkeys=false 隐藏键位角标，GuitarFretboardWindow 暴露把位跳转按钮', () => {
    render(
      <div>
        <OptionGrid
          showHotkeys={false}
          options={[{ id: 'M3', label: '大三度', hotkey: '1' }]}
          onSelect={() => {}}
        />
        <GuitarFretboardWindow isTouchPrimary />
      </div>
    );

    expect(screen.getByTestId('option-btn-M3')).not.toHaveTextContent('1');
    expect(screen.getByTestId('fret-jump-0-5')).toBeInTheDocument();
    expect(screen.getByTestId('fret-jump-12-17')).toBeInTheDocument();
  });

  it('PianoRollWindow 触屏模式下滑动位移取消误触，原地轻点抬起正常触发且不卡键', () => {
    vi.useFakeTimers();
    const onDown = vi.fn();
    const onUp = vi.fn();
    render(<PianoRollWindow isTouchPrimary onNoteDown={onDown} onNoteUp={onUp} />);

    const c4 = screen.getByTestId('piano-key-60');

    // 1. 模拟手指横向拖动超过阈值（位移 24px）：必须完全取消，0 误触
    fireEvent.pointerDown(c4, { pointerType: 'touch', pointerId: 1, clientX: 100, clientY: 50 });
    fireEvent.pointerMove(c4, { pointerType: 'touch', pointerId: 1, clientX: 124, clientY: 52 });
    fireEvent.pointerUp(c4, { pointerType: 'touch', pointerId: 1, clientX: 124, clientY: 52 });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onDown).not.toHaveBeenCalled();

    // 2. 模拟手指原地轻点抬起：触发发声并在 260ms 后自动释放
    fireEvent.pointerDown(c4, { pointerType: 'touch', pointerId: 2, clientX: 100, clientY: 50 });
    fireEvent.pointerUp(c4, { pointerType: 'touch', pointerId: 2, clientX: 101, clientY: 50 });
    expect(onDown).toHaveBeenCalledWith(60);
    act(() => {
      vi.advanceTimersByTime(280);
    });
    expect(onUp).toHaveBeenCalledWith(60);

    // 3. 模拟长按过程中触发 pointerCancel：立即释放不卡键
    fireEvent.pointerDown(c4, { pointerType: 'touch', pointerId: 3, clientX: 100, clientY: 50 });
    act(() => {
      vi.advanceTimersByTime(130);
    });
    expect(onDown).toHaveBeenCalledTimes(2);
    fireEvent.pointerCancel(c4, { pointerType: 'touch', pointerId: 3 });
    expect(onUp).toHaveBeenCalledTimes(2);

    vi.useRealTimers();
  });

  it('InstrumentScrollMinimap 触屏方向锁：纵滑交还页面滚动，横拖与轻点正常跳转', () => {
    const onSeek = vi.fn();
    render(
      <InstrumentScrollMinimap
        metrics={{ scrollRatio: 0.2, viewportRatio: 0.3, canScroll: true }}
        startLabel="A0"
        endLabel="C8"
        onSeekRatio={onSeek}
      />
    );

    const slider = screen.getByRole('slider');
    Object.defineProperty(slider, 'getBoundingClientRect', {
      value: () => ({ left: 0, width: 200, top: 0, height: 20, right: 200, bottom: 20 }),
    });

    // 1. 纵向滑动（dy=30, dx=2）必须放弃接管，不触发跳转
    fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 10, clientX: 80, clientY: 10 });
    fireEvent.pointerMove(slider, { pointerType: 'touch', pointerId: 10, clientX: 82, clientY: 40 });
    fireEvent.pointerUp(slider, { pointerType: 'touch', pointerId: 10, clientX: 82, clientY: 40 });
    expect(onSeek).not.toHaveBeenCalled();

    // 2. 横向拖动（dx=40, dy=2）必须接管滑轨并触发跳转
    fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 11, clientX: 80, clientY: 10 });
    fireEvent.pointerMove(slider, { pointerType: 'touch', pointerId: 11, clientX: 120, clientY: 12 });
    fireEvent.pointerUp(slider, { pointerType: 'touch', pointerId: 11, clientX: 120, clientY: 12 });
    expect(onSeek).toHaveBeenCalledTimes(1);

    // 3. 原地轻点（未超过方向锁阈值即抬起）应触发一次跳转
    fireEvent.pointerDown(slider, { pointerType: 'touch', pointerId: 12, clientX: 100, clientY: 10 });
    fireEvent.pointerUp(slider, { pointerType: 'touch', pointerId: 12, clientX: 101, clientY: 10 });
    expect(onSeek).toHaveBeenCalledTimes(2);
  });

  it('StaffWidget 支持 compact 紧凑高度与 viewBox 自适应缩放，且 widgets.css 允许纵滑防回归', () => {
    const { container } = render(
      <StaffWidget
        clef="grand"
        keyId="C_major"
        notes={[{ note: createSpelledNote('C', 0, 4), status: 'reference' }]}
        compact
      />
    );
    const card = screen.getByTestId('staff-widget');
    expect(card).toHaveStyle({ height: '178px' });
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('viewBox')).toMatch(/0 0 \d+ 245/);

    const css = fs.readFileSync(path.resolve(__dirname, '..', 'widgets.css'), 'utf-8');
    expect(css).toMatch(/\.mt-piano-viewport\s*\{[^}]*touch-action:\s*pan-x pan-y;/);
    expect(css).toMatch(/\.mt-fretboard-viewport\s*\{[^}]*touch-action:\s*pan-x pan-y;/);
    expect(css).toMatch(/\.mt-minimap-track\s*\{[^}]*touch-action:\s*pan-y;/);
  });
});
