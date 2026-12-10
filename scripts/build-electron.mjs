import { build } from 'esbuild';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 将 Electron 主进程与 preload 编译为标准 CommonJS (.cjs)，避免与前端 ESM 模块解析冲突
await build({
  entryPoints: [
    path.join(rootDir, 'electron', 'main.ts'),
    path.join(rootDir, 'electron', 'preload.ts'),
  ],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outdir: path.join(rootDir, 'dist-electron'),
  outExtension: { '.js': '.cjs' },
  external: ['electron'],
  sourcemap: true,
});

console.log('[build-electron] 已编译 dist-electron/main.cjs 与 preload.cjs');
