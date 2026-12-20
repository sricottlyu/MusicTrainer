[简体中文](#简体中文) | [English](#english)

<a id="简体中文"></a>

# MusicTrainer v0.2.0 架构重构与 Android 双端适配设计说明

> **文档状态**：已落地实施  
> **创建日期**：2026-12-20  
> **目标平台**：Windows 10 / 11（64 位 Electron） + Android 6.0 / API 23 及以上（Capacitor 7）  
> **技术栈**：TypeScript + React 18 + Vite 5 + Electron 33 + Capacitor 7 + VexFlow 4 + Web Audio API + Web MIDI API

---

## 1. 本次重构背景与发现的根因问题

在 V1 基础上从第一性原理重新审视整个仓库时，定位到 5 处结构优化空间与 2 个潜伏的真实 Bug：

1. **练耳插件单体膨胀**：原 `EarTrainerPlugin.tsx`（921 行）同时承担了双缓冲配置持久化、实时发声句柄追踪、判分算法、高亮推导和全部 JSX 排版，未来接入第二个练习插件难以复用。
2. **双硬件音频流与切音色竞态**：原 `audio-engine.ts` 与 `metronome.ts` 各自创建独立 `AudioContext`，在 Android 上易产生双流耗电与单侧仍处于 `suspended` 的静音问题；`setInstrument` 异步加载缺少序列号守卫，慢加载旧音色可能反向覆盖新选择。
3. **隐性 Bug #1（下行音程反向播音）**：`playChord` 强制对传入音符执行升序排序，导致下行音程题（例如 `G4 → Eb4`）在分解播音时被错误地从低往高播成上行音程。
4. **隐性 Bug #2（MIDI 重复初始化）**：练耳插件在依赖了 `activeSettings.referenceMode` 的 `useEffect` 内调用 `input.init()`，每次调整参考音进入下一题都会重复请求 MIDI 访问。
5. **触屏滑动误触与桌面交互冗余**：钢琴窗与吉他指板重复维护了两套边缘渐变遮罩逻辑，且 `pointerDown` 立即触发判题在手机触屏横向滑动找把位时会频繁误触，同时缺少 `pointercancel` 释放导致卡键。

---

## 2. 架构重构与双端适配决策

### 2.1 四层单向依赖架构
- **`src/platform/`（统一平台适配层）**：封装 `desktop-platform.ts`（Electron IPC + 自定义音源目录）、`android-platform.ts`（Capacitor 7 Preferences / StatusBar / App / Haptics）与 `web-platform.ts`，向上提供 `IPlatformAdapter` 与纯数据 `PlatformCapabilities`。
- **`src/core/`（微内核底座）**：
  - `music-theory/keys.ts` 增加只读查表缓存（返回拷贝防止外部误改）；
  - `audio-engine/` 新增 `audio-context-provider.ts` 统一向音频引擎和节拍器注入单一 `AudioContext`，导出 `BUILTIN_INSTRUMENTS` 唯一真相源，增加 `preserveOrder?: boolean`（修复下行音程原序分解播放）、`instrumentRequestSeq` 防乱序与 `unlock()` / `dispose()`；
  - `input-service/` 增加 `enableKeyboard` 开关（Android 端传 `false` 不绑定任何键盘事件监听）并让 `init()` 严格幂等；
  - 新增 `practice-session/` 下沉 `useStreamingSettings` 与 `useInstrumentVoiceBridge` 两个跨插件通用无头 Hook；
  - `widgets/` 抽离 `useScrollEdgeFade`、`useTouchSafePress`、`InstrumentScrollMinimap`，升级 `StaffWidget`（`React.memo` + PointerEvent 触屏预瞄落音）、`GuitarFretboardWindow`（把位跳转）、`OptionGrid`（`showHotkeys`）。
- **`src/shell/`（响应式宿主外壳）**：`bootstrap.ts` 统一装配共享音频上下文与平台适配器；`App.tsx` 负责单次 `input.init()`、首次交互 `audio.unlock()` 与切后台自动停音停节拍器；`TopBar.tsx` 在桌面与移动端自适应切换（移动端隐藏键盘琴键开关、节拍器收敛为悬浮卡片并接入返回键关闭）。
- **`src/plugins/ear-trainer/`（模块化插件）**：拆分为纯函数判分模块 `grading.ts`、控制器 `useEarTrainerController.ts`、三个 UI 子组件（`EarTrainerToolbar`、`PromptAndStaffDeck`、`AnswerDeck`）以及薄组装层 `EarTrainerPlugin.tsx`。

### 2.2 Android 方案选型与原生定制
采用 **Electron（Windows）+ Capacitor 7（Android）同源双壳方案**，复用 95% 以上业务代码与 6.78 MB 内置真实采样，离线可用且无需引入 Rust / NDK 等重型工具链：
- `MainActivity.java`：深蓝窗口背景 `#0b1120` 消除冷启动白屏闪烁、关闭 WebView 整页橡皮筋过度滚动、设置 `setMediaPlaybackRequiresUserGesture(false)` 放行冷启动首题发声；
- `styles.xml` 与 `ic_launcher_background.xml`：统一深色启动过渡主题；
- `build.gradle`：配置 `versionCode 2`、`versionName "0.2.0"` 及条件化加载本地 `keystore.properties` 的 Release 签名（密钥库文件与密码严格保留在本地 `.gitignore` 中，开源仓库不入库）。

### 2.3 构建与分包优化
- Vite `manualChunks` 独立拆分 `react` 与 `vexflow`，主业务包降至 ~88 KB（gzip ~30 KB），优化 Android WebView 冷启动速度；
- Windows 端使用 `electron-builder` 输出 64 位 NSIS 标准安装包与高压缩便携 `.7z` 压缩包，均嵌入多尺寸品牌图标 `resources/icon.ico`。

### 2.4 v0.2.1 竖屏真机修复与全区域上下滑屏
基于 Android 真机录屏定位并根治了 4 项移动端体验问题：
- **Android 15 (API 35) Edge-to-Edge 系统栏与挖孔屏避让**：在 `MainActivity.java` 通过 `WindowCompat`、`WindowInsetsControllerCompat` 与 `ViewCompat.setOnApplyWindowInsetsListener` 显式消费 `systemBars | displayCutout` 并填充 `#0b1120` 深蓝背景，彻底消除竖屏状态栏与横屏挖孔重叠。
- **根治竖屏横向撑爆**：给根容器、`mt-stage-host`、`.et-middle-deck` 及各卡片/乐器外壳统一补齐 `min-width: 0; max-width: 100%; overflow-x: hidden;`（Grid 使用 `minmax(0, 1fr)`）；`StaffWidget` 新增 `compact` 模式并为 SVG 设置 `viewBox` 等比缩放防裁切。
- **钢琴窗、吉他指板与蓝色滑轨全区域上下滚屏**：`.mt-piano-viewport` / `.mt-fretboard-viewport` / 琴键与品格升级为 `touch-action: pan-x pan-y;`；`.mt-minimap-track` 升级为 `touch-action: pan-y;` 并引入方向锁（纵滑直接放行页面上下滚动，横拖接管滑轨，原地轻点直接跳转）。
- **竖屏一屏紧凑精修**：移动端快捷条（`题型 / 作答 / 参数`）与播控三按钮（`重播 / 参考音 / 下一题`）均收紧为单行不换行，触屏隐藏冗余乐器引导文字。

---

<a id="english"></a>

# MusicTrainer v0.2.0 Architecture Refactor & Android Port Design

> **Status**: Implemented  
> **Created**: 2026-12-20  
> **Target Platforms**: Windows 10 / 11 (x64 Electron) + Android 6.0 / API 23+ (Capacitor 7)  
> **Tech Stack**: TypeScript + React 18 + Vite 5 + Electron 33 + Capacitor 7 + VexFlow 4 + Web Audio API + Web MIDI API

---

## 1. Refactor Motivation & Root Causes Found

Re-evaluating the V1 codebase from first principles surfaced five structural bottlenecks and two real hidden bugs:

1. **Monolithic Ear-Trainer Component**: `EarTrainerPlugin.tsx` (921 lines) mixed double-buffered settings persistence, voice lifecycle management, grading rules, highlight derivation, and full JSX layout in one file.
2. **Dual AudioContexts & Tone-Switch Race**: `audio-engine.ts` and `metronome.ts` each created a separate `AudioContext`, risking double hardware audio streams and asymmetric suspend states on Android. `setInstrument` lacked a sequence guard against out-of-order async bank loads.
3. **Hidden Bug #1 (Descending Interval Playback Order)**: `playChord` unconditionally sorted notes ascending, causing descending interval questions (e.g., `G4 -> Eb4`) to play upward during arpeggiation.
4. **Hidden Bug #2 (Repeated MIDI Initialization)**: Calling `input.init()` inside a `useEffect` depending on `activeSettings.referenceMode` re-initialized MIDI every time the reference mode changed.
5. **Touch Scroll Mis-taps & Desktop UI Leakage**: Duplicated edge-fade logic across piano and fretboard fired notes immediately on `pointerDown` without drag disambiguation or `pointercancel` cleanup, causing accidental grading and stuck keys on touchscreens.

---

## 2. Refactor & Dual-Platform Decisions

### 2.1 Four-Layer Unidirectional Architecture
- **`src/platform/`**: Encapsulates `desktop-platform.ts` (Electron IPC & custom soundpacks), `android-platform.ts` (Capacitor 7 Preferences / StatusBar / App / Haptics), and `web-platform.ts` behind `IPlatformAdapter` and pure-data `PlatformCapabilities`.
- **`src/core/`**:
  - `music-theory/keys.ts`: Adds defensive cached lookup maps for key signature alters and scales;
  - `audio-engine/`: Adds shared `audio-context-provider.ts`, exports `BUILTIN_INSTRUMENTS` as the single source of truth, adds `preserveOrder?: boolean` for descending intervals, adds `instrumentRequestSeq` race protection, and implements `unlock()` / `dispose()`;
  - `input-service/`: Adds `enableKeyboard` (disabled on Android to avoid binding dead keyboard listeners) and makes `init()` idempotent;
  - `practice-session/`: Extracts reusable `useStreamingSettings` and `useInstrumentVoiceBridge` headless hooks;
  - `widgets/`: Extracts `useScrollEdgeFade`, `useTouchSafePress`, and `InstrumentScrollMinimap`; upgrades `StaffWidget` (`React.memo` + pointer-based touch preview), `GuitarFretboardWindow` (fret jumps), and `OptionGrid` (`showHotkeys`).
- **`src/shell/`**: `bootstrap.ts` wires the shared `AudioContextProvider` and platform adapter; `App.tsx` owns single-shot `input.init()`, first-gesture `audio.unlock()`, and background auto-mute; `TopBar.tsx` switches cleanly between single-row desktop and compact mobile layout with a metronome popover and back-button handling.
- **`src/plugins/ear-trainer/`**: Decomposed into pure `grading.ts`, `useEarTrainerController.ts`, three UI subcomponents (`EarTrainerToolbar`, `PromptAndStaffDeck`, `AnswerDeck`), and a thin `EarTrainerPlugin.tsx` assembler.

### 2.2 Android Shell Selection & Native Customizations
Selected **Electron (Windows) + Capacitor 7 (Android)** to share >95% of application code and all 6.78 MB of built-in real samples offline without adding Rust or NDK toolchains:
- `MainActivity.java`: Sets `#0b1120` dark background, disables overscroll bounce, and enables `setMediaPlaybackRequiresUserGesture(false)` so question 1 plays smoothly on cold launch;
- `styles.xml` & `ic_launcher_background.xml`: Align launch splash and system bars with `#0b1120`;
- `build.gradle`: Sets `versionCode 2`, `versionName "0.2.0"`, and conditional release signing from local ignored `keystore.properties`.

### 2.3 Bundling & Packaging Optimization
- Vite `manualChunks` splits `react` and `vexflow`, trimming the main app chunk to ~88 KB (~30 KB gzipped) for faster WebView startup;
- Windows packaging uses `electron-builder` to output both an NSIS x64 installer and a high-compression portable x64 `.7z` archive with multi-size icon `resources/icon.ico`.

### 2.4 v0.2.1 Portrait Layout Fixes & Full-Area Vertical Scrolling
Resolved four real-device Android usability issues captured on screen recording:
- **Android 15 (API 35) Edge-to-Edge System Bar & Cutout Insets**: `MainActivity.java` applies `systemBars | displayCutout` padding with `#0b1120` background via `WindowCompat`, `WindowInsetsControllerCompat`, and `ViewCompat.setOnApplyWindowInsetsListener`, preventing status-bar and cutout overlaps in both portrait and landscape.
- **Zero Horizontal Overflow in Portrait**: Added `min-width: 0; max-width: 100%; overflow-x: hidden;` across root, stage, grid cards, and instrument shells (using `minmax(0, 1fr)` tracks); added `compact` mode and responsive SVG `viewBox` scaling to `StaffWidget`.
- **Vertical Page Scrolling Across Piano, Fretboard, and Scrub Bar**: Updated piano/fretboard viewports and keys/frets to `touch-action: pan-x pan-y;`; updated the minimap track to `touch-action: pan-y;` with gesture direction locking so vertical drags scroll the page smoothly while horizontal drags scrub and taps jump.
- **Compact Portrait Ergonomics**: Kept the mobile quick toolbar (`Mode / View / Params`) and the three prompt action buttons on single rows without wrapping, and hid redundant touch hint labels above instruments.
