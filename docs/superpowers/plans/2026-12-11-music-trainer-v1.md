[简体中文](#简体中文) | [English](#english)

<a id="简体中文"></a>

# MusicTrainer V1 实现计划书

> **执行指南**：按任务逐项采用测试驱动开发（TDD）流程推进，使用复选框（`- [ ]` / `- [x]`）跟踪完成状态。

**目标**：构建基于“一切皆插件”微内核架构的 Windows 桌面端音乐训练软件 MusicTrainer V1，包含六大解耦底座模块与全积木串联的综合练耳插件 `ear-trainer`。

**架构思路**：采用单向依赖的三层结构：底层 `src/core/*` 提供零同级耦合的乐理计算、Web Audio 真实多采样与电吉他箱体脉冲（Cab IR）效果链 + 双时钟节拍器、Web MIDI/键盘统一输入总线、持久化与弱项自适应抽题器、纯受控音乐 UI 积木（五线谱、滑动渐变钢琴窗、滑动渐变吉他指板、选项按钮与紧凑工具栏控件）；中层 `src/shell/*` 提供单行窄顶栏与 100% 开放主舞台宿主；上层 `src/plugins/ear-trainer/*` 通过 `PluginContext` 自由组合底座能力。

**技术栈**：TypeScript 5、React 18、Vite 5、Electron 33、VexFlow 4、Web Audio API、Web MIDI API、Vitest 2 + React Testing Library。

**设计规格文档**：`docs/superpowers/specs/2026-12-11-music-trainer-v1-design.md`

## 全局约束

- 目标运行环境：Windows 10 / Windows 11（64 位），基于 `Node.js (v24)` + `pnpm` + `Git`。
- 严禁使用纯振荡器电子合成音充当钢琴或吉他音色；必须使用真实乐器多采样 + 真实音箱 Cab IR 脉冲卷积，内置采样控制在约 6~10 MB，附 `NOTICE.md` 署名。
- 红线一（组件纯洁性）：`src/core/widgets/*` 严禁导入 `audio-engine`、`input-service`、`stats-adaptive`、`shell` 或 `plugins`。
- 红线二（插件隔离性）：`src/plugins/<A>/*` 严禁引用 `src/plugins/<B>/*`，只能通过 `PluginContext` 调用底座服务。
- 红线三（平台抽象性）：`src/core/*` 与 `src/plugins/*` 严禁直接访问 Node `fs` 或 `window.electronAPI`（统一经由注入的 `IStorageAdapter`）。
- 版本控制与双语规范：`GEMINI.md` 保留在 `.gitignore` 中绝不入库；每次变更按中英双语规范提交并附中文代码注释。

## 重点审查边界

1. **分解播放中途切题或重播竞态**：`arpeggio-then-block` 尚未播完时触发 `stopAll()` 或切下一题，必须递增 `playbackGeneration` 立即作废未触发的后续音符排程，严禁旧题残音窜入新题。
2. **MIDI 零力度抬键与和弦瞬时并发到达**：`0x90` 且力度为 `0` 的消息必须归一化为 `noteOff`；同时按下和弦时多个 `noteOn` 在数毫秒内连续到达，练耳插件必须使用同步引用与函数式更新累积音符，防止批处理丢音。
3. **开启“提示根音”时用户连根音一起按下**：当 `提示根音` 开启时，用户若按习惯连同根音一起弹下完整和弦，系统应自动吸收与提示根音相同的音，仅统计剩余构成音并正确判对。
4. **调号与临时还原号抵消**：在带升降号的调性下（如 `G_major` 含 `F#`）渲染自然还原音 `F4` 时，乐理内核必须返回显式还原号 `'n'`。
5. **候选池仅勾选 1 个条目时的防重复退化**：候选池长度为 `1` 时，防连续重复逻辑必须自动放行该唯一项，严禁死循环或抛错。

---

## 任务拆解清单

- [x] **任务 1：Electron + Vite + React + Vitest 脚手架与真实开源采样拉取**
  - 文件：`package.json`、`tsconfig.json`、`vite.config.ts`、`vitest.config.ts`、`electron/main.ts`、`electron/preload.ts`、`scripts/fetch-samples.mjs`、`NOTICE.md`
  - 产出：30 条真实三角钢琴采样、17 条真实电吉他清音采样、2 条箱体脉冲 WAV 文件，及安全 IPC 预加载桥。
- [x] **任务 2：`core/music-theory` 乐理计算内核**
  - 文件：`src/core/music-theory/{types,constants,notes,intervals,chords,keys,index}.ts`
  - 产出：`SpelledNote` 拼写与物理 MIDI 分离、上下行音程、三/七/强五和弦与转位、15 调号与 `I-IV-V-I` 终止式。
- [x] **任务 3：`core/stats-adaptive` 与 `core/input-service`**
  - 文件：`src/core/stats-adaptive/*`、`src/core/input-service/*`
  - 产出：跨平台存储适配器、冷启动/错题加权自适应抽题器、Web MIDI 热插拔与键盘双层输入总线。
- [x] **任务 4：`core/audio-engine` 多采样音频、电吉他箱体效果链与高精度节拍器**
  - 文件：`src/core/audio-engine/{types,guitar-fx,audio-engine,metronome,index}.ts`
  - 产出：半音插值与 80ms 平滑淡出、电吉他四倍过采样非线性削波与脉冲卷积效果链、Lookahead 双时钟节拍器。
- [x] **任务 5：`core/widgets` 解耦音乐视觉积木库与架构红线测试**
  - 文件：`src/core/widgets/{StaffWidget,PianoRollWindow,GuitarFretboardWindow,OptionGrid,ControlPills}.tsx`、`src/core/__tests__/architecture-boundaries.test.ts`
  - 产出：四大纯受控音乐积木、紧凑下拉选择器与开关芯片、三条架构解耦红线守卫测试。
- [x] **任务 6：`plugin-system`、`shell` 宿主外壳与 `plugins/ear-trainer` 综合练耳插件**
  - 文件：`src/core/plugin-system/*`、`src/shell/*`、`src/plugins/ear-trainer/*`、`src/App.tsx`
  - 产出：插件注册表、单行窄顶栏与开放主舞台、两行结构化无打断流式练耳插件。
- [x] **任务 7：全分支验证、桌面端真机冒烟测试、双语文档完善与 GitHub 推送**
  - 文件：`README.md`、`NOTICE.md`、架构设计文档与计划书
  - 验证：`pnpm test`、`pnpm run typecheck`、`pnpm run build` 与 `pnpm run smoke:electron` 全部通过。

---

<a id="english"></a>

# MusicTrainer V1 Implementation Plan

> **Execution Note**: Proceed task by task following Test-Driven Development (TDD), tracking progress with checkboxes (`- [ ]` / `- [x]`).

**Goal**: Build MusicTrainer V1, a Windows desktop music & theory training app powered by an "everything is a plugin" micro-kernel architecture with six decoupled core modules and the flagship `ear-trainer` plugin.

**Architecture**: Strict unidirectional three-layer structure: `src/core/*` provides zero-sibling-coupled theory math, Web Audio multi-sampling with electric guitar Cab IR processing and a dual-clock metronome, Web MIDI/keyboard input bus, storage abstraction and adaptive selector, controlled UI widgets (staff, piano roll, fretboard, option grids, and compact toolbar controls), and plugin contracts; `src/shell/*` renders a single-row compact top bar and 100% open stage; `src/plugins/ear-trainer/*` composes everything via `PluginContext`.

**Tech Stack**: TypeScript 5, React 18, Vite 5, Electron 33, VexFlow 4, Web Audio API, Web MIDI API, Vitest 2 + React Testing Library.

**Spec**: `docs/superpowers/specs/2026-12-11-music-trainer-v1-design.md`

## Global Constraints

- Target OS: Windows 10 / Windows 11 (64-bit) on `Node.js (v24)` + `pnpm` + `Git`.
- Never use raw electronic oscillator tones for instruments; bundle real multi-samples and Cab IR WAVs (~6–10 MB total) with `NOTICE.md`.
- Red Line 1 (Pure Widgets): `src/core/widgets/*` must never import `audio-engine`, `input-service`, `stats-adaptive`, `shell`, or `plugins`.
- Red Line 2 (Plugin Isolation): `src/plugins/<A>/*` must never import `src/plugins/<B>/*`; use `PluginContext` exclusively.
- Red Line 3 (Platform Abstraction): `src/core/*` and `src/plugins/*` must never directly touch Node `fs` or `window.electronAPI`; use `IStorageAdapter`.
- VCS & Bilingual Rules: Keep `GEMINI.md` ignored in `.gitignore`; maintain strict independent Chinese/English commits, releases, and Markdown docs.

## Review Focus

1. **Arpeggio Cancellation Race**: Triggering `stopAll()` or advancing questions mid-arpeggio must increment `playbackGeneration` and invalidate pending timers immediately so stale notes never bleed into the next question.
2. **MIDI `0x90` Zero-Velocity NoteOff & Chord Burst**: `0x90` with velocity `0` must normalize to `noteOff`; simultaneous chord MIDI events arriving within milliseconds must accumulate via synchronous refs so React batching never drops notes.
3. **Concurrent Root Absorption Under Root Hint**: When `Hint Root` is enabled, playing a full chord including the hinted root on MIDI/piano/fretboard must smartly absorb the duplicate root and grade the remaining tones accurately.
4. **Key Signature Natural Cancelation**: Natural notes contradicting sharp/flat key signatures (e.g., natural `F4` in `G_major`) must return explicit `'n'` natural accidentals.
5. **Single-Item Pool Degeneration**: When a custom drill selects only 1 item (`pool.length === 1`), anti-repeat logic must allow that single item without looping or throwing.

---

## Task Checklist

- [x] **Task 1: Electron + Vite + React + Vitest Scaffolding & Open-Source Real Audio Samples**
  - Files: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `electron/main.ts`, `electron/preload.ts`, `scripts/fetch-samples.mjs`, `NOTICE.md`
  - Deliverable: 30 real grand piano samples, 17 clean electric guitar samples, 2 Cab IR WAVs, and safe IPC bridge.
- [x] **Task 2: `core/music-theory` Kernel**
  - Files: `src/core/music-theory/{types,constants,notes,intervals,chords,keys,index}.ts`
  - Deliverable: `SpelledNote` spelling/MIDI separation, intervals, triads/sevenths/`power5` chords with inversions, 15 key signatures, and `I-IV-V-I` cadences.
- [x] **Task 3: `core/stats-adaptive` & `core/input-service`**
  - Files: `src/core/stats-adaptive/*`, `src/core/input-service/*`
  - Deliverable: Storage adapters, cold-start/error-weighted adaptive selector, Web MIDI hot-plug bus, and dual-layer keyboard map.
- [x] **Task 4: `core/audio-engine` Multi-Sampler, Guitar Cab IR Chain & Lookahead Metronome**
  - Files: `src/core/audio-engine/{types,guitar-fx,audio-engine,metronome,index}.ts`
  - Deliverable: Nearest-sample pitch interpolation with 80ms fadeout, 4x oversampled guitar clipping + Cab IR convolution chain, and dual-clock metronome.
- [x] **Task 5: `core/widgets` Decoupled Musical UI Library & Boundary Guard Tests**
  - Files: `src/core/widgets/{StaffWidget,PianoRollWindow,GuitarFretboardWindow,OptionGrid,ControlPills}.tsx`, `src/core/__tests__/architecture-boundaries.test.ts`
  - Deliverable: Controlled visual widgets, compact toolbar controls, and automated three-red-line boundary tests.
- [x] **Task 6: `plugin-system`, `shell` Host & `plugins/ear-trainer`**
  - Files: `src/core/plugin-system/*`, `src/shell/*`, `src/plugins/ear-trainer/*`, `src/App.tsx`
  - Deliverable: Plugin registry, single-row top bar, open stage host, and structured two-row `ear-trainer` plugin.
- [x] **Task 7: Whole-Branch Verification, Electron Smoke Test, Bilingual Docs & GitHub Sync**
  - Files: `README.md`, `NOTICE.md`, design spec, and implementation plan
  - Verification: `pnpm test`, `pnpm run typecheck`, `pnpm run build`, and `pnpm run smoke:electron` all green.
