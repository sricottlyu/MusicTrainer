import { spawn } from 'node:child_process';
import * as http from 'node:http';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 1. 先构建最新的 Electron 主进程与 preload
await new Promise((resolve, reject) => {
  const buildProc = spawn(process.execPath, [path.join(rootDir, 'scripts', 'build-electron.mjs')], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  buildProc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`build-electron 退出码 ${code}`))));
});

// 2. 启动 Vite 开发服务器
const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
const viteProc = spawn(process.execPath, [viteBin], {
  cwd: rootDir,
  stdio: 'inherit',
});

// 3. 轮询等待 http://localhost:5173 就绪后拉起桌面窗口
async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await new Promise((resolve) => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 500);
      });
      req.on('error', () => resolve(false));
    });
    if (ok) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('等待 Vite 开发服务器启动超时');
}

await waitForServer('http://localhost:5173');

const electronCli = path.join(rootDir, 'node_modules', 'electron', 'cli.js');
const electronProc = spawn(process.execPath, [electronCli, path.join(rootDir, 'dist-electron', 'main.cjs')], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_DEV_SERVER_URL: 'http://localhost:5173',
  },
});

electronProc.on('exit', () => {
  viteProc.kill();
  process.exit(0);
});
