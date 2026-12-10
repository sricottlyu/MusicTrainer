import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 使用相对路径 './'，确保 Electron 打包后通过 file:// 协议加载静态页面与采样资源时不产生路径丢失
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
  },
});
