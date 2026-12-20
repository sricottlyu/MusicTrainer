import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const resourcesDir = path.join(rootDir, 'resources');
fs.mkdirSync(resourcesDir, { recursive: true });

// 预计算 CRC32 查找表用于标准 PNG chunk 校验
const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function blendPixel(buf, size, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= size || y >= size || a <= 0) return;
  const idx = (y * size + x) * 4;
  const srcA = clamp01(a);
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/**
 * 渲染 MusicTrainer 品牌图标（深蓝渐变圆角底 + 钢琴键 + 亮蓝紫色音符）
 */
function renderIconRgba(size, { round = false, insetScale = 1.0 } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const s = size;
  const c = s / 2;
  const aa = Math.max(1.0, s / 180);

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const px = x + 0.5;
      const py = y + 0.5;

      // 归一化到 [-0.5, 0.5]
      const nx = (px - c) / (s * insetScale);
      const ny = (py - c) / (s * insetScale);

      // 1. 背景徽标（圆形或圆角矩形）
      let bgDist;
      if (round) {
        bgDist = Math.hypot(nx, ny) - 0.46;
      } else {
        bgDist = sdRoundedBox(nx, ny, 0, 0, 0.45, 0.45, 0.115);
      }

      if (bgDist < aa / s) {
        const bgAlpha = clamp01(0.5 - (bgDist * s) / aa);
        const t = clamp01((nx + ny + 0.9) / 1.8);
        // 深海蓝 -> 靛蓝紫渐变
        let br = 15 + (30 - 15) * t;
        let bg = 23 + (41 - 23) * t;
        let bb = 42 + (90 - 42) * t;

        // 顶部柔和光晕
        const glow = Math.exp(-((nx + 0.1) ** 2 + (ny + 0.25) ** 2) * 5.2);
        br += 38 * glow;
        bg += 86 * glow;
        bb += 165 * glow;

        blendPixel(buf, s, x, y, br, bg, bb, bgAlpha);

        // 内描边细高光
        const borderDist = Math.abs(bgDist + 0.008);
        if (borderDist < 0.009) {
          const borderAlpha = clamp01(1 - borderDist / 0.009) * 0.28 * bgAlpha;
          blendPixel(buf, s, x, y, 147, 197, 253, borderAlpha);
        }
      }

      // 2. 下半部三枚钢琴白键（象征钢琴训练）
      const keyTop = 0.08;
      const keyBottom = 0.34;
      const keyW = 0.145;
      const keyGap = 0.022;
      const keyPositions = [-keyW - keyGap, 0, keyW + keyGap];

      for (const kx of keyPositions) {
        const d = sdRoundedBox(nx, ny, kx, (keyTop + keyBottom) / 2, keyW / 2, (keyBottom - keyTop) / 2, 0.025);
        if (d < aa / s) {
          const alpha = clamp01(0.5 - (d * s) / aa);
          const shade = clamp01((ny - keyTop) / (keyBottom - keyTop));
          blendPixel(buf, s, x, y, 248 - shade * 24, 250 - shade * 18, 252 - shade * 12, alpha);
        }
      }

      // 3. 两枚钢琴黑键
      const blackTop = 0.075;
      const blackBottom = 0.235;
      const blackW = 0.082;
      const blackPositions = [-(keyW + keyGap) / 2, (keyW + keyGap) / 2];
      for (const bx of blackPositions) {
        const d = sdRoundedBox(nx, ny, bx, (blackTop + blackBottom) / 2, blackW / 2, (blackBottom - blackTop) / 2, 0.018);
        if (d < aa / s) {
          const alpha = clamp01(0.5 - (d * s) / aa);
          blendPixel(buf, s, x, y, 15, 23, 42, alpha);
        }
      }

      // 4. 上方亮蓝渐变双八分音符徽标
      // 两个倾斜椭圆符头
      const drawNoteHead = (hcx, hcy) => {
        const dx = nx - hcx;
        const dy = ny - hcy;
        const rx = dx * Math.cos(0.32) - dy * Math.sin(0.32);
        const ry = dx * Math.sin(0.32) + dy * Math.cos(0.32);
        const d = (Math.hypot(rx / 0.072, ry / 0.052) - 1) * 0.052;
        if (d < aa / s) {
          const alpha = clamp01(0.5 - (d * s) / aa);
          const gt = clamp01((nx + 0.2) / 0.45);
          blendPixel(buf, s, x, y, 96 + gt * 71, 165 - gt * 26, 250, alpha);
        }
      };

      drawNoteHead(-0.145, -0.045);
      drawNoteHead(0.115, -0.095);

      // 符干
      const stemL = sdRoundedBox(nx, ny, -0.085, -0.17, 0.018, 0.13, 0.008);
      const stemR = sdRoundedBox(nx, ny, 0.175, -0.215, 0.018, 0.125, 0.008);
      for (const sd of [stemL, stemR]) {
        if (sd < aa / s) {
          const alpha = clamp01(0.5 - (sd * s) / aa);
          const gt = clamp01((nx + 0.2) / 0.45);
          blendPixel(buf, s, x, y, 96 + gt * 71, 165 - gt * 26, 250, alpha);
        }
      }

      // 倾斜横梁 (Beam)
      const beamSlopeY = -0.295 - ((nx + 0.085) / 0.26) * 0.045;
      if (nx >= -0.103 && nx <= 0.193) {
        const dy = Math.abs(ny - beamSlopeY) - 0.026;
        if (dy < aa / s) {
          const alpha = clamp01(0.5 - (dy * s) / aa);
          const gt = clamp01((nx + 0.2) / 0.45);
          blendPixel(buf, s, x, y, 96 + gt * 71, 165 - gt * 26, 250, alpha);
        }
      }
    }
  }

  return buf;
}

/**
 * 将多个尺寸的 PNG buffer 封装为标准 Windows .ico 文件（Vista+ 原生支持 PNG-in-ICO）
 */
function buildIcoFromPngs(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (icon)
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const { size, png } of entries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.png)]);
}

const icon512Png = encodePng(512, 512, renderIconRgba(512));
const icon256Png = encodePng(256, 256, renderIconRgba(256));
fs.writeFileSync(path.join(resourcesDir, 'icon-512.png'), icon512Png);
fs.writeFileSync(path.join(resourcesDir, 'icon-256.png'), icon256Png);

const icoSizes = [16, 32, 48, 64, 256];
const icoEntries = icoSizes.map((sz) => ({
  size: sz,
  png: encodePng(sz, sz, renderIconRgba(sz)),
}));
fs.writeFileSync(path.join(resourcesDir, 'icon.ico'), buildIcoFromPngs(icoEntries));

// 若已初始化 Android 工程，则同步生成各密度 launcher 图标
const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
if (fs.existsSync(androidResDir)) {
  const densities = [
    { dir: 'mipmap-mdpi', launcher: 48, foreground: 108 },
    { dir: 'mipmap-hdpi', launcher: 72, foreground: 162 },
    { dir: 'mipmap-xhdpi', launcher: 96, foreground: 216 },
    { dir: 'mipmap-xxhdpi', launcher: 144, foreground: 324 },
    { dir: 'mipmap-xxxhdpi', launcher: 192, foreground: 432 },
  ];

  for (const d of densities) {
    const outDir = path.join(androidResDir, d.dir);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, 'ic_launcher.png'),
      encodePng(d.launcher, d.launcher, renderIconRgba(d.launcher))
    );
    fs.writeFileSync(
      path.join(outDir, 'ic_launcher_round.png'),
      encodePng(d.launcher, d.launcher, renderIconRgba(d.launcher, { round: true }))
    );
    fs.writeFileSync(
      path.join(outDir, 'ic_launcher_foreground.png'),
      encodePng(d.foreground, d.foreground, renderIconRgba(d.foreground, { insetScale: 0.72 }))
    );
  }
  console.log('[generate-icons] 已同步生成 Android 全密度 launcher 图标');
}

console.log('[generate-icons] 已生成 resources/icon-512.png、icon-256.png 与 icon.ico');
