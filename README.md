[简体中文](#简体中文) | [English](#english)

<a id="简体中文"></a>

# MusicTrainer

面向钢琴与电吉他学习者的**插件化跨平台音乐与乐理综合训练软件（Windows 10 / 11 + Android）**。

项目遵循“**微内核底座 + 独立练习插件 + 统一平台适配层**”架构：底层提供与具体题型彻底解耦的乐理计算内核、共享单一硬件音频上下文的真实多采样与电吉他箱体脉冲（Cab IR）效果链、高精度双时钟节拍器、Web MIDI / 键盘输入总线、通用流式训练会话 Hook、布局无关且同时精雕鼠标与触屏手势的音乐视觉积木库（五线谱、滑动渐变钢琴窗、带 0 品空弦列的滑动渐变吉他指板、选项按钮与紧凑工具栏控件）以及弱项自适应统计引擎；上层练习全部以独立插件形式自由拼装。

## 双端下载与运行

可前往 [GitHub Releases](https://github.com/sricottlyu/MusicTrainer/releases) 直接下载正式安装包：

- **Windows 10 / 11（64 位）**：`MusicTrainer-Windows-x64-Setup-<version>.exe`（标准安装程序）或 `MusicTrainer-Windows-x64-Portable-<version>.7z`（解压即用绿色包）；
- **Android（Android 6.0 / API 23 及以上）**：`MusicTrainer-Android-v<version>.apk`（纯离线内置四档真实采样音色）。

## 双端差异化交互设计

- **Windows 桌面端**：单行窄顶栏 + 两行对齐“出题 / 交互”常驻工具栏；支持 Web MIDI 电钢琴热插拔直连、训练流快捷键（`Space` 重播、`R` 参考音、`Enter` 下一题、`1~9` 快选）及电脑虚拟琴键映射；鼠标点击零延迟响应。
- **Android 触屏端**：彻底关闭电脑键盘监听与快捷键提示（不渲染“键盘琴键”开关及 `<kbd>` / 数字角标）；钢琴窗与吉他指板配备**全景迷你拖动滑轨条**、把位快捷跳转按钮以及**多指独立触控防误触机制**（横向滑动自动取消触发、原地轻点饱满发声、长按自由延音并兼容 `pointercancel` 防卡键）；顶栏收敛为紧凑结构，节拍器与参数栏按需展开并支持系统返回键优先收起；适配刘海屏/手势条安全区、竖横屏无缝布局切换、切后台自动停音停节拍器与轻触震动反馈。

## 开发与打包指令

环境要求：`Node.js >= 20`（推荐 v24）、`pnpm`；如需本地打包 Android APK，还需 `JDK 21` 与 `Android SDK (android-35)`（通过环境变量 `JAVA_HOME` 与 `ANDROID_HOME` 指定）。

```powershell
# 1. 桌面开发模式（自动编译主进程并拉起带热更新的 Electron 窗口）
pnpm dev

# 2. 运行全量单元测试、组件集成测试与架构解耦红线守卫测试
pnpm test

# 3. TypeScript 静态类型检查
pnpm run typecheck

# 4. 打包 Windows 64 位标准安装包与绿色便携 7z 包（输出至 release/）
pnpm run package:win

# 5. 同步 Web 产物至 Android Capacitor 工程并编译 Release APK
pnpm run package:android
```

## 核心架构与目录说明

```text
electron/                  # Electron 桌面外壳与安全 IPC 桥（MIDI 静默授权、本地 JSON 存储、自定义音源扫描）
android/                   # Capacitor 7 原生 Android 工程（深色主题、冷启动音频放行、旋转不重建会话）
src/
  platform/                # 【平台适配层】隔离 Electron / Capacitor Android / Web 差异与平台能力模型
  core/                    # 【微内核底座】同级模块低耦合，严禁反向依赖 shell / plugins / platform
    music-theory/          # 音高拼写与物理 MIDI 分离、音程/和弦/强五和弦、15 调号（内置缓存）与 I-IV-V-I 终止式
    audio-engine/          # 共享单 AudioContextProvider、多采样插值、电吉他 4x 过采样 + Cab IR 卷积、高精度节拍器
    input-service/         # 幂等 Web MIDI 热插拔直通与按平台启停的电脑键盘双层输入总线
    stats-adaptive/        # IStorageAdapter 存储抽象与冷启动/错题加权弱项自适应抽题器
    practice-session/      # 跨插件通用流式双缓冲配置 Hook 与乐器发声桥接 Hook
    widgets/               # 纯受控视觉积木（五线谱 / 触屏防误触钢琴窗 & 吉他指板 / 全景滑轨 / 选项按钮 / 紧凑控件）
    plugin-system/         # 插件契约、平台能力摘要类型与注册表
  shell/                   # 【响应式宿主外壳】桌面单行顶栏 / 移动端紧凑顶栏 + 节拍器弹窗 + 开放主舞台
  plugins/
    ear-trainer/           # 【综合练耳插件】纯函数判分 + 控制器 + 工具栏/播控与谱面/作答区子组件
public/
  samples/                 # 内置真实三角钢琴、电吉他清音多采样与真实音箱 Cab IR 脉冲文件（详见 NOTICE.md）
```

## 如何导入自定义真实音源包（Windows 桌面端）

Windows 桌面端启动时会自动扫描 `%APPDATA%\MusicTrainer\soundpacks\`（Android 端当前专注于内置四档真实采样音色，暂不提供自定义音源导入入口）：

1. 在 `soundpacks` 下新建一个子文件夹，例如 `my-strat-clean`；
2. 放入若干真实乐器录音文件（支持 `.ogg` / `.wav` / `.mp3`，每隔 2~4 个半音一条即可，引擎会自动完成邻近半音插值）；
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
4. 重启桌面端后，顶部全局音色栏即可直接切换使用该音色。

## 如何新增一个练习插件

所有练习插件互不耦合：
1. 在 `src/plugins/` 下新建文件夹，导出一个实现 `MusicPluginDefinition` 接口的对象；
2. 按需复用 `src/core/practice-session` 中的 `useStreamingSettings` / `useInstrumentVoiceBridge`，组合 `src/core/widgets` 视觉积木，并通过宿主注入的 `context` 使用 `audio`、`input`、`stats`、`storage`、`platform`、`triggerHaptic` 与 `registerBackHandler`；
3. 在 `src/App.tsx` 的默认插件列表中加入该插件对象，宿主顶栏即自动接入入口与统计简报。

## 许可协议与音频署名

- 项目源码采用 **MIT + NO CLAUDE License (MITNC-1.0)** 协议（见 `LICENSE`）；
- 内置真实三角钢琴采样、电吉他采样与音箱脉冲响应（Cab IR）的原始作者与开放许可署名详见 `NOTICE.md`。

---

<a id="english"></a>

# MusicTrainer

A **plugin-based cross-platform music & music-theory training application (Windows 10 / 11 + Android)** built for piano and electric guitar learners.

Following a **micro-kernel core + independent practice plugins + unified platform adapter layer** architecture, the core provides a fully decoupled music theory engine, a real multi-sampled audio engine with electric guitar cabinet impulse response (Cab IR) processing sharing a single hardware `AudioContext`, a high-precision dual-clock metronome, an idempotent Web MIDI / keyboard input bus, reusable streaming session hooks, layout-agnostic musical UI widgets refined for both mouse and multi-touch gestures, and an adaptive weakness-tracking selector. Practice exercises live as independent plugins that compose these building blocks freely.

## Downloads

Download ready-to-use installers from [GitHub Releases](https://github.com/sricottlyu/MusicTrainer/releases):

- **Windows 10 / 11 (x64)**: `MusicTrainer-Windows-x64-Setup-<version>.exe` (NSIS installer) or `MusicTrainer-Windows-x64-Portable-<version>.7z` (portable archive);
- **Android (Android 6.0 / API 23+)**: `MusicTrainer-Android-v<version>.apk` (offline-ready with all four built-in real sampled tones).

## Platform-Specific Interaction Model

- **Windows Desktop**: Single-row compact top bar and two-row aligned Question/Interaction toolbars; hot-plug Web MIDI pass-through, training shortcuts (`Space` replay, `R` reference, `Enter` next, `1–9` quick pick), optional virtual piano keys, and zero-latency mouse interaction.
- **Android Touch**: Cleanly disables keyboard listeners and omits keyboard-only UI (virtual keyboard toggle, `<kbd>` hints, and option hotkey badges); equips the piano roll and guitar fretboard with **minimap scrub sliders**, fret position jumps, and **multi-touch drag-cancel disambiguation** (dragging scrolls without false notes, tapping plays full notes, holding sustains cleanly, and `pointercancel` prevents stuck keys); adapts portrait and landscape layouts with safe-area insets, a compact metronome popover, collapsible parameter drawer, back-button dismissal, background auto-mute, and light haptic feedback.

## Development & Packaging

Prerequisites: `Node.js >= 20` (v24 recommended), `pnpm`. Local Android APK builds also require `JDK 21` and `Android SDK (android-35)` configured via `JAVA_HOME` and `ANDROID_HOME`.

```powershell
# 1. Desktop development mode (builds Electron main process and launches HMR window)
pnpm dev

# 2. Run all unit tests, integration tests, and architecture boundary guard tests
pnpm test

# 3. TypeScript static type checking
pnpm run typecheck

# 4. Package Windows x64 installer and portable 7z archive (outputs to release/)
pnpm run package:win

# 5. Sync built web assets to Capacitor Android and compile Release APK
pnpm run package:android
```

## Architecture & Directory Layout

```text
electron/                  # Electron desktop shell & safe IPC bridge (silent MIDI auth, JSON storage, custom soundpack scan)
android/                   # Capacitor 7 native Android project (dark theme, autoplay unlock, rotation-safe activity)
src/
  platform/                # [Platform Layer] Electron / Capacitor Android / Web adapters & capability flags
  core/                    # [Micro-Kernel Core] Low sibling coupling; never imports shell, plugins, or platform
    music-theory/          # Spelled note vs physical MIDI separation, intervals/chords/power5, cached 15 keys & cadences
    audio-engine/          # Shared AudioContextProvider, multi-sample interpolation, 4x oversampled guitar + Cab IR, metronome
    input-service/         # Idempotent Web MIDI bus & platform-gated keyboard listener
    stats-adaptive/        # IStorageAdapter abstraction & cold-start/error-weighted adaptive selector
    practice-session/      # Shared streaming double-buffered settings & instrument voice bridge hooks
    widgets/               # Controlled UI widgets (Staff / touch-safe PianoRoll & Fretboard / Minimap / OptionGrid / Controls)
    plugin-system/         # Plugin contract, PlatformCapabilities type & registry
  shell/                   # [Responsive Host Shell] Desktop / mobile compact top bar, metronome popover & open stage
  plugins/
    ear-trainer/           # [Ear Trainer Plugin] Pure grading module, controller hook & three UI subcomponents
public/
  samples/                 # Bundled real grand piano, clean electric guitar multi-samples & Cab IR WAVs (see NOTICE.md)
```

## Importing Custom Real Soundpacks (Windows Desktop)

On startup, the Windows desktop app scans `%APPDATA%\MusicTrainer\soundpacks\` (Android currently focuses on the four built-in real sampled tones without a custom soundpack importer):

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
4. Restart the desktop app and switch to your custom tone directly from the top bar.

## Adding a New Practice Plugin

Practice plugins are completely isolated from each other:
1. Create a directory under `src/plugins/` exporting a `MusicPluginDefinition` object;
2. Reuse `useStreamingSettings` and `useInstrumentVoiceBridge` from `src/core/practice-session`, compose widgets from `src/core/widgets`, and consume `audio`, `input`, `stats`, `storage`, `platform`, `triggerHaptic`, and `registerBackHandler` via `context`;
3. Register the plugin in the default plugin list in `src/App.tsx`.

## License & Audio Attributions

- Source code license: **MIT + NO CLAUDE License (MITNC-1.0)** (see `LICENSE`);
- Built-in real piano samples, electric guitar samples, and cabinet impulse responses (Cab IR): see `NOTICE.md`.
