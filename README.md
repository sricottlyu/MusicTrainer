[简体中文](#简体中文) | [English](#english)

<a id="简体中文"></a>

# MusicTrainer

面向钢琴与电吉他学习者的**插件化音乐与乐理综合训练桌面端（Windows 10 / 11）**。

项目遵循“**微内核底座 + 独立练习插件**”架构：底层提供与具体题型彻底解耦的乐理计算内核、真实多采样音频与电吉他箱体脉冲（Cab IR）效果链、高精度双时钟节拍器、Web MIDI / 键盘输入总线、布局无关的音乐界面积木库（五线谱、滑动渐变钢琴窗、带 0 品空弦列的滑动渐变吉他指板、选项按钮与紧凑工具栏控件）以及弱项自适应统计引擎；上层练习全部以独立插件形式自由拼装。

## 快速启动

环境要求：`Node.js >= 20`（推荐 v24）、`pnpm`。

```powershell
# 1. 开发模式（自动编译主进程并拉起带热更新的 Electron 桌面窗口）
pnpm dev

# 2. 运行全量自动化单元测试、组件集成测试与架构解耦红线守卫测试
pnpm test

# 3. TypeScript 静态类型检查
pnpm run typecheck

# 4. 构建生产产物并以独立桌面窗口启动
pnpm start
```

## 核心架构与目录说明

```text
electron/                  # Electron 主进程与预加载安全 IPC 桥（MIDI 静默授权、本地 JSON 存储、自定义音源扫描）
src/
  core/                    # 【底座核心层】同级模块零耦合，严禁反向依赖 shell 或 plugins
    music-theory/          # 音高拼写与物理 MIDI 分离、音程/和弦/强五和弦、15 调号与 I-IV-V-I 终止式
    audio-engine/          # 真实多采样插值、80ms 防爆音包络、电吉他 4x 过采样削波 + Cab IR 卷积、高精度节拍器
    input-service/         # Web MIDI 热插拔直通（含 0x90 零力度松键归一化）与电脑键盘快捷键/虚拟琴键映射
    stats-adaptive/        # IStorageAdapter 存储抽象与冷启动/错题加权弱项自适应抽题器
    widgets/               # 100% 布局解耦的纯受控视觉积木（五线谱 / 钢琴窗 / 吉他指板 / 选项按钮 / 紧凑控件）
    plugin-system/         # 插件标准接口契约与注册表
  shell/                   # 【轻量宿主外壳】全局窄顶栏 + 100% 开放主舞台容器
  plugins/
    ear-trainer/           # 【V1 首发实战插件】综合练耳（单音 / 音程 / 和弦，串联全部底座积木）
public/
  samples/                 # 开源真实三角钢琴、电吉他清音多采样与真实吉他音箱 Cab IR 脉冲文件（详见 NOTICE.md）
```

## 如何导入自定义真实音源包

软件启动时会自动扫描系统应用数据目录下的 `soundpacks` 文件夹（Windows 下路径为 `%APPDATA%\MusicTrainer\soundpacks\`）：

1. 在 `soundpacks` 下新建一个子文件夹，例如 `my-strat-clean`；
2. 放入若干真实乐器录音文件（支持 `.ogg` / `.wav` / `.mp3`，无需每个半音都提供，每隔 2~4 个半音一条即可，引擎会自动完成邻近半音插值）；
3. 在该子文件夹内新建 `manifest.json`，标明对应物理 MIDI 键位（如中央 C `C4` 为 `60`，低音 `E2` 为 `40`）：
   ```json
   {
     "id": "my-strat-clean",
     "label": "我的芬达清音",
     "samples": {
       "40": "E2.wav",
       "45": "A2.wav",
       "50": "D3.wav",
       "55": "G3.wav",
       "59": "B3.wav",
       "64": "E4.wav"
     }
   }
   ```
4. 重启软件后，顶部全局音色栏即可直接切换使用该音色。

## 如何新增一个练习插件

所有练习插件互不耦合：
1. 在 `src/plugins/` 下新建文件夹（如 `src/plugins/sight-reading/`），导出一个实现 `MusicPluginDefinition` 接口的对象；
2. 在插件组件内按需组合 `src/core/widgets` 中的 `StaffWidget`、`PianoRollWindow`、`GuitarFretboardWindow`、`OptionGrid`，并通过宿主注入的 `context` 使用 `audio`、`input`、`stats` 与 `storage`；
3. 在 `src/App.tsx` 的默认插件列表中加入该插件对象，顶部导航栏即自动出现入口并接管其持久化与统计简报。

## 开源许可与音频署名

- 项目源码许可详见 `LICENSE`；
- 内置真实三角钢琴采样、电吉他采样与音箱脉冲响应（Cab IR）的原始作者与开放许可署名详见 `NOTICE.md`。

---

<a id="english"></a>

# MusicTrainer

A **plugin-based desktop music & music-theory training application (Windows 10 / 11)** built for piano and electric guitar learners.

Following a **micro-kernel core + independent practice plugins** architecture, the core provides a fully decoupled music theory engine, real multi-sampled audio engine with electric guitar cabinet impulse response (Cab IR) processing, high-precision dual-clock metronome, Web MIDI / keyboard input bus, layout-agnostic musical UI widgets (staff notation, scrollable edge-faded piano roll, scrollable edge-faded guitar fretboard with open-string fret 0, option grids, and compact toolbar controls), and an adaptive weakness-tracking selector. Practice exercises live as independent plugins that compose these building blocks freely.

## Quick Start

Prerequisites: `Node.js >= 20` (v24 recommended), `pnpm`.

```powershell
# 1. Development mode (compiles Electron main process and launches desktop window with HMR)
pnpm dev

# 2. Run all unit tests, component integration tests, and architecture boundary guard tests
pnpm test

# 3. TypeScript static type checking
pnpm run typecheck

# 4. Build production bundles and launch standalone desktop window
pnpm start
```

## Architecture & Directory Layout

```text
electron/                  # Electron main process & preload IPC bridge (silent MIDI auth, local JSON storage, custom soundpack scan)
src/
  core/                    # [Core Layer] Zero sibling coupling; never imports shell or plugins
    music-theory/          # Spelled note vs physical MIDI separation, intervals/chords/power5, 15 keys & I-IV-V-I cadences
    audio-engine/          # Real multi-sample interpolation, 80ms de-click fadeout, 4x oversampled guitar + Cab IR chain, metronome
    input-service/         # Web MIDI hot-plug bus (with 0x90 vel=0 NoteOff normalization) + keyboard shortcuts/virtual keys
    stats-adaptive/        # IStorageAdapter abstraction & cold-start/error-weighted adaptive item selector
    widgets/               # 100% layout-decoupled controlled UI blocks (Staff / PianoRoll / Fretboard / OptionGrid / Compact Controls)
    plugin-system/         # Standard MusicPluginDefinition contract & registry
  shell/                   # [Lightweight Host Shell] Compact global top bar + 100% open stage container
  plugins/
    ear-trainer/           # [V1 Flagship Plugin] Comprehensive ear trainer (single note / interval / chord)
public/
  samples/                 # Open-source real grand piano, clean electric guitar multi-samples & Cab IR WAVs (see NOTICE.md)
```

## Importing Custom Real Soundpacks

On startup, the application scans the `soundpacks` directory inside user data (`%APPDATA%\MusicTrainer\soundpacks\` on Windows):

1. Create a subfolder under `soundpacks`, e.g. `my-strat-clean`;
2. Place real instrument recordings (`.ogg`, `.wav`, or `.mp3` — one sample every 2–4 semitones is enough, as pitch interpolation fills intermediate notes);
3. Add a `manifest.json` mapping physical MIDI numbers (e.g. `60` for `C4`, `40` for low `E2`) to filenames:
   ```json
   {
     "id": "my-strat-clean",
     "label": "My Strat Clean",
     "samples": {
       "40": "E2.wav",
       "45": "A2.wav",
       "50": "D3.wav",
       "55": "G3.wav",
       "59": "B3.wav",
       "64": "E4.wav"
     }
   }
   ```
4. Restart the app and switch to your custom tone directly from the top bar.

## Adding a New Practice Plugin

Practice plugins are completely isolated from each other:
1. Create a directory under `src/plugins/` (e.g. `src/plugins/sight-reading/`) exporting a `MusicPluginDefinition` object;
2. Compose `StaffWidget`, `PianoRollWindow`, `GuitarFretboardWindow`, `OptionGrid`, and toolbar controls from `src/core/widgets`, consuming `audio`, `input`, `stats`, and `storage` via the injected `context`;
3. Register the plugin in the default plugin list in `src/App.tsx`; the shell top bar automatically exposes it and tracks its stats.

## License & Audio Attributions

- Source code license: see `LICENSE`;
- Built-in real piano samples, electric guitar samples, and cabinet impulse responses (Cab IR): see `NOTICE.md`.
