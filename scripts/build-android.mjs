import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const androidDir = path.join(rootDir, 'android');
const releaseDir = path.join(rootDir, 'release');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

if (!fs.existsSync(androidDir)) {
  throw new Error('未找到 android/ 目录，请先运行 npx cap add android');
}

const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const env = { ...process.env };
if (!env.ANDROID_HOME && env.ANDROID_SDK_ROOT) {
  env.ANDROID_HOME = env.ANDROID_SDK_ROOT;
}

console.log('[build-android] 开始执行 Gradle assembleRelease...');
const result = spawnSync(gradlew, ['assembleRelease'], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env,
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

const apkDir = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release');
const signedApk = path.join(apkDir, 'app-release.apk');
const unsignedApk = path.join(apkDir, 'app-release-unsigned.apk');
const sourceApk = fs.existsSync(signedApk) ? signedApk : unsignedApk;

if (!fs.existsSync(sourceApk)) {
  throw new Error(`未在 ${apkDir} 找到编译完成的 APK 产物`);
}

fs.mkdirSync(releaseDir, { recursive: true });
const outApk = path.join(releaseDir, `MusicTrainer-Android-v${pkg.version}.apk`);
fs.copyFileSync(sourceApk, outApk);
console.log(`[build-android] 已输出 APK: ${outApk}`);
