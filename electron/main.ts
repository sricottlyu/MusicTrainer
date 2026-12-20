import { app, BrowserWindow, ipcMain, session } from 'electron';
import { existsSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

/**
 * 清洗本地存储命名空间与键名，防止路径穿越
 */
function sanitizeSegment(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new Error(`非法的存储路径片段: ${raw}`);
  }
  return cleaned;
}

/**
 * 获取本地存储 JSON 文件路径（位于操作系统标准应用数据目录 userData 下）
 */
function getStorageFilePath(namespace: string, key: string): string {
  const safeNs = sanitizeSegment(namespace);
  const safeKey = sanitizeSegment(key);
  return path.join(app.getPath('userData'), 'storage', safeNs, `${safeKey}.json`);
}

/**
 * 注册安全受控的本地文件存储与自定义音源扫描 IPC 接口
 */
function registerIpcHandlers(): void {
  ipcMain.handle('storage:readJson', async (_event, namespace: string, key: string) => {
    const filePath = getStorageFilePath(namespace, key);
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      return JSON.parse(content) as unknown;
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw err;
    }
  });

  ipcMain.handle('storage:writeJson', async (_event, namespace: string, key: string, value: unknown) => {
    const filePath = getStorageFilePath(namespace, key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(value, null, 2), 'utf-8');
  });

  // 扫描用户自定义音源文件夹：%APPDATA%/MusicTrainer/soundpacks/<packDir>/manifest.json
  ipcMain.handle('soundpacks:scanCustom', async () => {
    const packsRoot = path.join(app.getPath('userData'), 'soundpacks');
    try {
      await fs.mkdir(packsRoot, { recursive: true });
      const entries = await fs.readdir(packsRoot, { withFileTypes: true });
      const manifests: Array<{
        id: string;
        label: string;
        packDirName: string;
        samples: Record<string, string>;
      }> = [];

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const manifestPath = path.join(packsRoot, entry.name, 'manifest.json');
        try {
          const raw = await fs.readFile(manifestPath, 'utf-8');
          const parsed = JSON.parse(raw) as {
            id?: string;
            label?: string;
            samples?: Record<string, string>;
          };
          if (parsed && typeof parsed.samples === 'object' && parsed.samples !== null) {
            const safeDir = sanitizeSegment(entry.name);
            manifests.push({
              id: `custom:${parsed.id ?? safeDir}`,
              label: parsed.label ?? entry.name,
              packDirName: entry.name,
              samples: parsed.samples,
            });
          }
        } catch {
          // 跳过格式不合法或缺少 manifest.json 的子目录
        }
      }
      return manifests;
    } catch {
      return [];
    }
  });

  // 安全读取指定自定义音源目录内的单个音频文件二进制数据（兼容开发态 localhost 与打包态 file://）
  ipcMain.handle('soundpacks:readSampleBuffer', async (_event, packDirName: string, fileName: string) => {
    const packsRoot = path.resolve(app.getPath('userData'), 'soundpacks');
    const packDir = path.resolve(packsRoot, packDirName);
    const targetFile = path.resolve(packDir, fileName);

    // 严格防止相对路径越界访问 soundpacks 以外的本地文件
    if (!packDir.startsWith(packsRoot + path.sep) || !targetFile.startsWith(packDir + path.sep)) {
      throw new Error('非法的自定义音源文件路径');
    }
    const buf = await fs.readFile(targetFile);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  });
}

/**
 * 配置默认会话权限：对 Web MIDI 与音频设备权限静默放行，让电钢琴即插即用
 */
function configureMediaAndMidiPermissions(): void {
  const allowedPermissions = new Set(['midi', 'midiSysex', 'media', 'audioCapture']);

  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return allowedPermissions.has(permission);
  });

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });
}

async function createMainWindow(): Promise<BrowserWindow> {
  const isSmokeTest = process.argv.includes('--smoke-test');
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;

  const iconPath = path.join(__dirname, '..', 'resources', 'icon.ico');

  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 660,
    show: !isSmokeTest,
    title: 'MusicTrainer',
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    icon: existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isSmokeTest) {
    const timeout = setTimeout(() => {
      console.error('[SMOKE_TEST_FAIL] 等待主界面挂载超时');
      app.exit(1);
    }, 10000);

    win.webContents.on('did-fail-load', (_e, code, desc) => {
      clearTimeout(timeout);
      console.error(`[SMOKE_TEST_FAIL] 页面加载失败 (${code}): ${desc}`);
      app.exit(1);
    });

    win.webContents.on('render-process-gone', (_e, details) => {
      clearTimeout(timeout);
      console.error(`[SMOKE_TEST_FAIL] 渲染进程异常退出: ${details.reason}`);
      app.exit(1);
    });

    win.webContents.on('did-finish-load', async () => {
      const start = Date.now();
      while (Date.now() - start < 7000) {
        try {
          const mounted = await win.webContents.executeJavaScript(
            'Boolean(document.querySelector("[data-testid=\\"app-shell\\"]"))'
          );
          if (mounted) {
            clearTimeout(timeout);
            console.log('[SMOKE_TEST_OK] Electron 桌面宿主与插件主舞台成功挂载');
            app.exit(0);
            return;
          }
        } catch {
          // 等待 React 完成首次渲染
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      clearTimeout(timeout);
      console.error('[SMOKE_TEST_FAIL] 未检测到 [data-testid="app-shell"] 节点');
      app.exit(1);
    });
  }

  if (devServerUrl && !isSmokeTest) {
    await win.loadURL(devServerUrl);
  } else {
    const indexHtml = path.join(__dirname, '..', 'dist', 'index.html');
    await win.loadFile(indexHtml);
  }

  return win;
}

app.whenReady().then(async () => {
  configureMediaAndMidiPermissions();
  registerIpcHandlers();
  await createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
