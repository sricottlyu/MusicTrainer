import '@testing-library/jest-dom/vitest';

// 为 jsdom 测试环境补充 ResizeObserver 基础桩，方便响应式五线谱与滚动视口组件在单测中正常挂载
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}
