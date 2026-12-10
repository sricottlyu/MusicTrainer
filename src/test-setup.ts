import '@testing-library/jest-dom/vitest';

// 为 jsdom 测试环境补充 ResizeObserver 基础桩
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}

// 为 jsdom 补充 SVGElement.getBBox 基础度量桩，使 VexFlow 4 能在单元测试中执行真实 SVG 排版
if (typeof SVGElement !== 'undefined' && typeof (SVGElement.prototype as SVGGGraphicsLike).getBBox !== 'function') {
  (SVGElement.prototype as SVGGGraphicsLike).getBBox = () => ({
    x: 0,
    y: 0,
    width: 14,
    height: 14,
  });
}

interface SVGGGraphicsLike extends SVGElement {
  getBBox?: () => { x: number; y: number; width: number; height: number };
}
