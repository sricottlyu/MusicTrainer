import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const samplesRoot = path.join(rootDir, 'public', 'samples');

const STEP_SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/**
 * 将采样文件名中的音名（如 Cs2, Ds4, Fs3, A0, Bb3）解析为标准 MIDI 编号（C4 = 60）
 */
function noteFileToMidi(filename) {
  const m = /^([A-G])(s|#|b)?(-?\d+)\.(ogg|mp3|wav)$/i.exec(filename);
  if (!m) return null;
  const step = m[1].toUpperCase();
  const acc = (m[2] ?? '').toLowerCase();
  const octave = Number(m[3]);
  const alter = acc === 's' || acc === '#' ? 1 : acc === 'b' ? -1 : 0;
  return (octave + 1) * 12 + STEP_SEMITONES[step] + alter;
}

/**
 * 校验下载下来的二进制数据是否为合法音频文件头，杜绝把 404 HTML 错误页当成采样保存
 */
function isValidAudioBuffer(buf, ext) {
  if (!buf || buf.length < 512) return false;
  const lower = ext.toLowerCase();
  if (lower === '.ogg') {
    return buf.subarray(0, 4).toString('ascii') === 'OggS';
  }
  if (lower === '.wav') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WAVE'
    );
  }
  if (lower === '.mp3') {
    if (buf.subarray(0, 3).toString('ascii') === 'ID3') return true;
    return buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
  }
  return false;
}

/**
 * 下载二进制或 JSON（优先直连 fetch，失败时回退调用系统 curl.exe，自动兼容环境变量代理）
 */
async function downloadBytes(url) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'MusicTrainer-SampleFetcher/0.1' },
    });
    clearTimeout(timer);
    if (res.ok) {
      return Buffer.from(await res.arrayBuffer());
    }
  } catch {
    // 直连超时或网络受阻时回退至 curl 代理尝试
  }

  const envProxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY || '';
  const attempts = envProxy ? [['--proxy', envProxy], []] : [[]];

  for (const proxyArgs of attempts) {
    try {
      const { stdout } = await execFileAsync(
        'curl.exe',
        ['-sSL', '--fail', '--max-time', '25', ...proxyArgs, url],
        { encoding: 'buffer', maxBuffer: 25 * 1024 * 1024 }
      );
      if (stdout && stdout.length > 0) return stdout;
    } catch {
      // 继续尝试下一种通道
    }
  }
  throw new Error(`无法下载资源: ${url}`);
}

async function downloadJson(url) {
  const bytes = await downloadBytes(url);
  return JSON.parse(bytes.toString('utf-8'));
}

/**
 * 并发限制下载辅助函数
 */
async function mapConcurrent(items, limit, worker) {
  const results = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const current = idx++;
      if (current >= items.length) break;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

/**
 * 1. 拉取 Salamander 三角钢琴多采样（每隔 3 个半音一条真实采样，覆盖 A0 ~ C8）
 */
async function fetchPianoSamples() {
  const outDir = path.join(samplesRoot, 'piano');
  await fs.mkdir(outDir, { recursive: true });

  const notes = [
    'A0',
    'C1', 'Ds1', 'Fs1', 'A1',
    'C2', 'Ds2', 'Fs2', 'A2',
    'C3', 'Ds3', 'Fs3', 'A3',
    'C4', 'Ds4', 'Fs4', 'A4',
    'C5', 'Ds5', 'Fs5', 'A5',
    'C6', 'Ds6', 'Fs6', 'A6',
    'C7', 'Ds7', 'Fs7', 'A7',
    'C8',
  ];

  const samplesMap = {};
  await mapConcurrent(notes, 6, async (noteName) => {
    const candidates = [
      {
        ext: '.ogg',
        file: `${noteName}.ogg`,
        url: `https://cdn.jsdelivr.net/gh/nbrosowsky/tonejs-instruments@master/samples/piano/${noteName}.ogg`,
      },
      {
        ext: '.mp3',
        file: `${noteName}.mp3`,
        url: `https://tonejs.github.io/audio/salamander/${noteName}.mp3`,
      },
      {
        ext: '.mp3',
        file: `${noteName}.mp3`,
        url: `https://raw.githubusercontent.com/Tonejs/audio/master/salamander/${noteName}.mp3`,
      },
    ];

    for (const c of candidates) {
      try {
        const buf = await downloadBytes(c.url);
        if (isValidAudioBuffer(buf, c.ext)) {
          await fs.writeFile(path.join(outDir, c.file), buf);
          const midi = noteFileToMidi(c.file);
          if (midi !== null) {
            samplesMap[String(midi)] = c.file;
            return;
          }
        }
      } catch {
        // 尝试下一个镜像地址
      }
    }
    throw new Error(`钢琴采样下载失败: ${noteName}`);
  });

  const manifest = {
    id: 'piano',
    label: '三角钢琴',
    license: 'CC-BY-3.0 (Salamander Grand Piano by Alexander Holm)',
    samples: Object.fromEntries(
      Object.entries(samplesMap).sort((a, b) => Number(a[0]) - Number(b[0]))
    ),
  };
  await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
  console.log(`[fetch-samples] 钢琴多采样完成，共 ${Object.keys(samplesMap).length} 条真实采样`);
}

/**
 * 2. 拉取 Karoryfer 真实电吉他清音多采样
 */
async function fetchElectricGuitarSamples() {
  const outDir = path.join(samplesRoot, 'electric-clean');
  await fs.mkdir(outDir, { recursive: true });

  let entries = [];
  try {
    const list = await downloadJson(
      'https://api.github.com/repos/nbrosowsky/tonejs-instruments/contents/samples/guitar-electric'
    );
    if (Array.isArray(list)) {
      const oggs = list.filter((item) => typeof item.name === 'string' && item.name.endsWith('.ogg'));
      const mp3s = list.filter((item) => typeof item.name === 'string' && item.name.endsWith('.mp3'));
      entries = (oggs.length > 0 ? oggs : mp3s).map((item) => ({
        name: item.name,
        ext: path.extname(item.name),
        urls: [
          `https://cdn.jsdelivr.net/gh/nbrosowsky/tonejs-instruments@master/samples/guitar-electric/${item.name}`,
          item.download_url,
        ].filter(Boolean),
      }));
    }
  } catch {
    // GitHub API 受限时回退已知音名列表
    const fallbackNotes = [
      'Cs2', 'E2', 'Fs2', 'A2', 'C3', 'Ds3', 'Fs3', 'A3',
      'C4', 'Ds4', 'Fs4', 'A4', 'C5', 'Ds5', 'Fs5', 'A5', 'C6',
    ];
    entries = fallbackNotes.map((n) => ({
      name: `${n}.ogg`,
      ext: '.ogg',
      urls: [
        `https://cdn.jsdelivr.net/gh/nbrosowsky/tonejs-instruments@master/samples/guitar-electric/${n}.ogg`,
        `https://raw.githubusercontent.com/nbrosowsky/tonejs-instruments/master/samples/guitar-electric/${n}.ogg`,
      ],
    }));
  }

  const samplesMap = {};
  await mapConcurrent(entries, 6, async (entry) => {
    const midi = noteFileToMidi(entry.name);
    if (midi === null) return;
    for (const url of entry.urls) {
      try {
        const buf = await downloadBytes(url);
        if (isValidAudioBuffer(buf, entry.ext)) {
          await fs.writeFile(path.join(outDir, entry.name), buf);
          samplesMap[String(midi)] = entry.name;
          return;
        }
      } catch {
        // 尝试备用地址
      }
    }
  });

  if (Object.keys(samplesMap).length < 8) {
    throw new Error(`电吉他采样数量不足（仅成功 ${Object.keys(samplesMap).length} 条）`);
  }

  const manifest = {
    id: 'electric-clean',
    label: '电吉他清音',
    license: 'CC-BY-3.0 (Karoryfer Samples via tonejs-instruments)',
    samples: Object.fromEntries(
      Object.entries(samplesMap).sort((a, b) => Number(a[0]) - Number(b[0]))
    ),
  };
  await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
  console.log(`[fetch-samples] 电吉他清音多采样完成，共 ${Object.keys(samplesMap).length} 条真实采样`);
}

/**
 * 3. 拉取两条真实吉他音箱箱体脉冲响应（Cab IR .wav）用于过载与高增益失真卷积
 */
async function fetchCabIrSamples() {
  const outDir = path.join(samplesRoot, 'cab-irs');
  await fs.mkdir(outDir, { recursive: true });

  const candidates = [];

  try {
    const namList = await downloadJson(
      'https://api.github.com/repos/tone-3000/neural-amp-modeler-wasm/contents/ui/public/irs'
    );
    if (Array.isArray(namList)) {
      for (const item of namList) {
        if (typeof item.name === 'string' && item.name.toLowerCase().endsWith('.wav') && item.size < 600000) {
          candidates.push({
            name: item.name,
            source: 'tone-3000/neural-amp-modeler-wasm (MIT)',
            url: item.download_url,
          });
        }
      }
    }
  } catch {
    // 继续查备用开源 IR 仓库
  }

  if (candidates.length < 2) {
    try {
      const rodList = await downloadJson(
        'https://api.github.com/repos/orodamaral/Speaker-Cabinets-IRs/contents'
      );
      if (Array.isArray(rodList)) {
        for (const item of rodList) {
          if (typeof item.name === 'string' && item.name.toLowerCase().endsWith('.wav') && item.size < 600000) {
            candidates.push({
              name: item.name,
              source: 'orodamaral/Speaker-Cabinets-IRs',
              url: item.download_url,
            });
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const validIrs = [];
  for (const cand of candidates) {
    if (validIrs.length >= 2) break;
    try {
      const buf = await downloadBytes(cand.url);
      if (isValidAudioBuffer(buf, '.wav')) {
        validIrs.push({ ...cand, buf });
      }
    } catch {
      // 跳过失败项
    }
  }

  if (validIrs.length === 0) {
    throw new Error('未能从开源仓库下载到任何有效的吉他箱体 Cab IR (.wav) 文件');
  }

  const overdriveIr = validIrs[0];
  const distortionIr = validIrs[1] ?? validIrs[0];

  await fs.writeFile(path.join(outDir, 'overdrive-cab.wav'), overdriveIr.buf);
  await fs.writeFile(path.join(outDir, 'distortion-cab.wav'), distortionIr.buf);
  await fs.writeFile(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(
      {
        overdrive: { file: 'overdrive-cab.wav', originalName: overdriveIr.name, source: overdriveIr.source },
        distortion: { file: 'distortion-cab.wav', originalName: distortionIr.name, source: distortionIr.source },
      },
      null,
      2
    ),
    'utf-8'
  );
  console.log(
    `[fetch-samples] 箱体 Cab IR 完成: overdrive=${overdriveIr.name}, distortion=${distortionIr.name}`
  );
}

await fetchPianoSamples();
await fetchElectricGuitarSamples();
await fetchCabIrSamples();
