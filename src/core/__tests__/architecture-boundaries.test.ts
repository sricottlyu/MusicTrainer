import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

function collectSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      results.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe('架构解耦三条红线守卫测试', () => {
  const srcRoot = path.resolve(__dirname, '..', '..');

  it('红线一：core/widgets 视觉积木严禁直接导入 audio-engine、input-service、stats-adaptive、practice-session、shell、plugins、platform 或 Capacitor', () => {
    const widgetFiles = collectSourceFiles(path.join(srcRoot, 'core', 'widgets'));
    expect(widgetFiles.length).toBeGreaterThan(0);

    const forbiddenPattern =
      /from\s+['"][^'"]*(audio-engine|input-service|stats-adaptive|practice-session|shell|plugins|platform|@capacitor)[^'"]*['"]/;
    for (const file of widgetFiles) {
      const code = fs.readFileSync(file, 'utf-8');
      expect(code, `违规越界导入于文件: ${file}`).not.toMatch(forbiddenPattern);
    }
  });

  it('红线二：plugins 下各插件目录严禁跨插件互相导入', () => {
    const pluginsDir = path.join(srcRoot, 'plugins');
    if (!fs.existsSync(pluginsDir)) return;
    const pluginFolders = fs
      .readdirSync(pluginsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    for (const folder of pluginFolders) {
      const files = collectSourceFiles(path.join(pluginsDir, folder));
      for (const file of files) {
        const code = fs.readFileSync(file, 'utf-8');
        for (const other of pluginFolders) {
          if (other === folder) continue;
          expect(code, `插件 ${folder} 违规导入了兄弟插件 ${other}`).not.toContain(`plugins/${other}`);
          expect(code).not.toContain(`../${other}`);
        }
      }
    }
  });

  it('红线三：core 与 plugins 生产代码严禁直接调用 Node fs、Electron 或 Capacitor/platform 实现层', () => {
    const files = [
      ...collectSourceFiles(path.join(srcRoot, 'core')),
      ...collectSourceFiles(path.join(srcRoot, 'plugins')),
    ];
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf-8');
      expect(code, `核心/插件代码违规直接使用 node:fs: ${file}`).not.toMatch(/from\s+['"](node:)?fs(\/promises)?['"]/);
      expect(code, `核心/插件代码违规直接耦合 electronAPI: ${file}`).not.toContain('electronAPI');
      expect(code, `核心/插件代码违规直接导入 electron: ${file}`).not.toMatch(/from\s+['"]electron['"]/);
      expect(code, `核心/插件代码违规直接导入 @capacitor: ${file}`).not.toMatch(/from\s+['"]@capacitor\//);
      expect(code, `核心/插件代码违规直接导入 platform 实现层: ${file}`).not.toMatch(/from\s+['"][^'"]*platform['"]/);
    }
  });
});
