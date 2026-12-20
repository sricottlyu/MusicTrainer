import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 使用相对路径 './'，确保 Electron 打包与 Capacitor Android 本地加载静态页面和采样资源时不产生路径丢失
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // 独立拆分 React 与 VexFlow，优化 Android WebView 冷启动首屏解析耗时
        manualChunks: {
          react: ['react', 'react-dom'],
          vexflow: ['vexflow'],
        },
      },
    },
  },
});
