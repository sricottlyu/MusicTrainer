# MusicTrainer V1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建基于“一切皆插件”微内核架构的 Windows 桌面端音乐训练软件 MusicTrainer V1，包含六大解耦底座模块与全积木串联的综合练耳插件 `ear-trainer`。

**Architecture:** 采用单向依赖的三层结构：底层 `src/core/*` 提供零同级耦合的乐理计算、Web Audio 真实多采样与电吉他 Cab IR 效果链 + 双时钟节拍器、Web MIDI/键盘统一输入总线、持久化与弱项自适应抽题器、纯受控音乐 UI 积木（五线谱、滑动渐变钢琴窗、滑动渐变吉他指板、选项按钮组）；中层 `src/shell/*` 提供窄顶栏与 100% 开放主舞台宿主；上层 `src/plugins/ear-trainer/*` 通过 `PluginContext` 自由组合底座能力。

**Tech Stack:** TypeScript 5, React 18, Vite 5, Electron 33, VexFlow 4, Web Audio API, Web MIDI API, Vitest 2 + React Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-11-music-trainer-v1-design.md`

## Global Constraints

- 目标运行环境：Windows 10 / Windows 11（64 位），基于 `Node.js (v24)` + `pnpm` + `Git`。
- 严禁使用纯振荡器电子合成音充当钢琴或吉他音色；必须使用真实乐器多采样 + 真实音箱 Cab IR 脉冲卷积，且总内置采样控制在约 6~10 MB，附 `NOTICE.md` 署名。
- 红线一（组件纯洁性）：`src/core/widgets/*` 严禁 `import` `audio-engine`、`input-service`、`stats-adaptive`、`shell` 或 `plugins`。
- 红线二（插件隔离性）：`src/plugins/<A>/*` 严禁引用 `src/plugins/<B>/*`，只能通过 `PluginContext` 调用底座服务。
- 红线三（平台抽象性）：`src/core/*` 与 `src/plugins/*` 严禁直接访问 Node `fs` 或 `window.electronAPI`（统一经由注入的 `IStorageAdapter`）。
- 版本控制与代码风格：`GEMINI.md` 必须保留在 `.gitignore` 中绝不入库；每次变更使用简体中文提交 Git commit，源码辅以清晰简体中文注释。

## Review Focus

1. **分解播放中途切题/重播竞态**：`arpeggio-then-block` 尚未播完时触发 `stopAll()` 或切下一题，必须递增 `playbackGeneration` 立即作废未触发的后续音符排程，严禁旧题残音窜入新题（由 Task 4 测试覆盖）。
2. **MIDI `0x90` 零力度抬键与和弦瞬时并发到达**：`status=0x90, velocity=0` 必须归一化为 `noteOff`；同时按下和弦时多个 `noteOn` 在数毫秒内连续到达，练耳插件必须使用同步 Ref + 函数式更新累积音符，防止 React 批处理丢音（由 Task 3 与 Task 6 测试覆盖）。
3. **开启“提示根音”时用户连根音一起按下**：当 `提示根音` 开启（根音已标蓝作为基准）时，用户若按习惯连同根音一起弹下完整和弦（如 `C4+E4+G4`），系统应自动忽略/吸收与提示根音相同的音，准确提取剩余构成音判对（由 Task 6 测试覆盖）。
4. **调号与临时还原号（`♮`）抵消**：在带升降号的调性下（如 `G_major` 含 `F#`）渲染自然还原音（如 `F4`）时，乐理内核必须返回显式还原号 `'n'`，确保五线谱画出 `♮`（由 Task 2 测试覆盖）。
5. **候选池仅勾选 1 个条目时的防重复退化**：专项突破仅勾选 1 个知识点（`pool.length === 1`）时，`AdaptiveSelector` 的防连续重复逻辑必须自动放行该唯一项，严禁死循环或抛错（由 Task 3 测试覆盖）。

---

### Task 1: Electron + Vite + React + Vitest 脚手架与真实开源采样资源拉取

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/test-setup.ts`
- Create: `electron/main.ts`, `electron/preload.ts`, `scripts/build-electron.mjs`, `scripts/dev.mjs`, `scripts/fetch-samples.mjs`
- Create: `public/samples/piano/manifest.json`, `public/samples/electric-clean/manifest.json`, `public/samples/cab-irs/overdrive-cab.wav`, `public/samples/cab-irs/distortion-cab.wav`, `NOTICE.md`

**Interfaces:**
- Produces:
  - `window.electronAPI`: `{ readStorageJson(ns: string, key: string): Promise<unknown>, writeStorageJson(ns: string, key: string, data: unknown): Promise<void>, scanCustomSoundpacks(): Promise<CustomSoundpackManifest[]> }`
  - `public/samples/<pack>/manifest.json`: `{ id: string, label: string, samples: Record<string, string> }`

- [ ] **Step 1: 编写工程配置、Electron 主进程/预加载脚本及构建脚本**（`vite.config.ts` 设 `base: './'`；`package.json` 配置 `pnpm.onlyBuiltDependencies: ["electron", "esbuild"]`；`electron/main.ts` 静默放行 `midi`/`midiSysex` 并支持 `--smoke-test` 参数）
- [ ] **Step 2: 安装依赖并执行 `scripts/fetch-samples.mjs` 拉取校验真实钢琴采样、电吉他清音采样与真音箱 Cab IR WAV 文件，生成 `NOTICE.md`**
- [ ] **Step 3: 运行 `pnpm run typecheck` 验证 0 错误并提交中文 commit**

---

### Task 2: `core/music-theory` 乐理计算内核

**Files:**
- Create: `src/core/music-theory/types.ts`, `src/core/music-theory/constants.ts`, `src/core/music-theory/notes.ts`, `src/core/music-theory/intervals.ts`, `src/core/music-theory/chords.ts`, `src/core/music-theory/keys.ts`, `src/core/music-theory/index.ts`
- Test: `src/core/music-theory/__tests__/music-theory.test.ts`

**Interfaces:**
- Produces:
  - `SpelledNote`, `IntervalSpec`, `ChordQualitySpec`, `KeySignatureSpec`
  - `createSpelledNote(step: NoteStep, alter: AlterValue, octave: number): SpelledNote`
  - `formatSpelledNote(note: SpelledNote, unicodeAccidental?: boolean): string`
  - `midiToSpelledNoteInKey(midi: number, keyId: string): SpelledNote`
  - `transposeByInterval(root: SpelledNote, intervalId: string, direction?: 'up' | 'down'): SpelledNote`
  - `buildChord(root: SpelledNote, qualityId: string, inversion?: number): SpelledNote[]`
  - `getScaleNotes(keyId: string, octave?: number): SpelledNote[]`
  - `getRequiredAccidentalForKey(note: SpelledNote, keyId: string): '#' | 'b' | 'n' | '##' | 'bb' | null`
  - `getSolfegeLabel(midi: number, keyId: string): string`
  - `buildCadenceProgression(keyId: string, baseOctave?: number): SpelledNote[][]`

- [ ] **Step 1: 编写失败单测（含等音异名 `F#4` vs `Gb4`、`D4 + M3 = F#4`、`power5` 强五和弦与转位、`G_major` 下自然 `F4` 返回 `'n'` 还原号、`I-IV-V-I` 终止式）**
- [ ] **Step 2: 运行 `pnpm test` 确认 RED**
- [ ] **Step 3: 实现 `src/core/music-theory/*`**
- [ ] **Step 4: 运行 `pnpm test` 与 `pnpm run typecheck` 确认 GREEN 并提交中文 commit**

---

### Task 3: `core/stats-adaptive` 与 `core/input-service`

**Files:**
- Create: `src/core/stats-adaptive/types.ts`, `src/core/stats-adaptive/storage-adapters.ts`, `src/core/stats-adaptive/adaptive-selector.ts`, `src/core/stats-adaptive/stats-service.ts`, `src/core/stats-adaptive/index.ts`
- Create: `src/core/input-service/types.ts`, `src/core/input-service/input-service.ts`, `src/core/input-service/index.ts`
- Test: `src/core/stats-adaptive/__tests__/stats-adaptive.test.ts`, `src/core/input-service/__tests__/input-service.test.ts`

**Interfaces:**
- Produces:
  - `IStorageAdapter`, `KnowledgeItemStat`, `IStatsService`, `selectAdaptiveItem(items: string[], statsMap: Record<string, KnowledgeItemStat>, options: { mode: 'adaptive' | 'uniform', lastItemId?: string | null, rng?: () => number }): string`
  - `IInputService`, `createInputService(options?: { midiAccessProvider?: () => Promise<MIDIAccess | null>, targetWindow?: Window }): IInputService`

- [ ] **Step 1: 编写失败单测（含冷启动探索、错题提权、`pool.length === 1` 不死循环、MIDI `0x90 velocity=0` 归一化为 `noteOff`、输入框聚焦时键盘琴键自动避让）**
- [ ] **Step 2: 运行 `pnpm test` 确认 RED**
- [ ] **Step 3: 实现 `stats-adaptive` 与 `input-service`**
- [ ] **Step 4: 运行 `pnpm test` 与 `pnpm run typecheck` 确认 GREEN 并提交中文 commit**

---

### Task 4: `core/audio-engine` 多采样音频、电吉他 Cab IR 效果链与高精度节拍器

**Files:**
- Create: `src/core/audio-engine/types.ts`, `src/core/audio-engine/guitar-fx.ts`, `src/core/audio-engine/audio-engine.ts`, `src/core/audio-engine/metronome.ts`, `src/core/audio-engine/index.ts`
- Test: `src/core/audio-engine/__tests__/audio-engine.test.ts`

**Interfaces:**
- Consumes: `BuiltinInstrumentId`, `InstrumentId`, `ChordPlayMode`, `PlayOptions`
- Produces: `IAudioEngine`, `IMetronomeEngine`, `createAudioEngine(...)`, `createMetronomeEngine(...)`

- [ ] **Step 1: 编写失败单测（含最近采样查找与 `2 ** ((target - base)/12)` 插值、80ms 平滑止音包络、电吉他多声部先汇流再经 4x 过采样 `WaveShaperNode` + `ConvolverNode` Cab IR + `makeupGain`、分解播放中途 `stopAll()` 立即取消后续定时器、节拍器 `30~240 BPM` 强弱拍 Lookahead 调度）**
- [ ] **Step 2: 运行 `pnpm test` 确认 RED**
- [ ] **Step 3: 实现 `audio-engine` 与 `metronome`**
- [ ] **Step 4: 运行 `pnpm test` 与 `pnpm run typecheck` 确认 GREEN 并提交中文 commit**

---

### Task 5: `core/widgets` 解耦音乐视觉积木库与架构红线测试

**Files:**
- Create: `src/core/widgets/types.ts`, `src/core/widgets/StaffWidget.tsx`, `src/core/widgets/PianoRollWindow.tsx`, `src/core/widgets/GuitarFretboardWindow.tsx`, `src/core/widgets/OptionGrid.tsx`, `src/core/widgets/ControlPills.tsx`, `src/core/widgets/widgets.css`, `src/core/widgets/index.ts`
- Test: `src/core/widgets/__tests__/widgets.test.tsx`, `src/core/__tests__/architecture-boundaries.test.ts`

**Interfaces:**
- Consumes: `SpelledNote`, `getRequiredAccidentalForKey`, `getSolfegeLabel` from `src/core/music-theory`
- Produces: `StaffWidget`, `PianoRollWindow`, `GuitarFretboardWindow`, `OptionGrid`, `SegmentedPills`, `MultiSelectDropdown`

- [ ] **Step 1: 编写失败组件测试与架构边界守卫测试（五线谱 `grand`/`treble_8vb`/着色/点击落音；钢琴窗 88 键/标签切换/尽头遮罩收起；吉他指板 1 弦在上 6 弦在下、0 品空弦点击、品数显隐、同音高亮；架构红线零越界导入断言）**
- [ ] **Step 2: 运行 `pnpm test` 确认 RED**
- [ ] **Step 3: 实现四大音乐视觉组件与样式**
- [ ] **Step 4: 运行 `pnpm test` 与 `pnpm run typecheck` 确认 GREEN 并提交中文 commit**

---

### Task 6: `plugin-system`、`shell` 宿主外壳与 `plugins/ear-trainer` 综合练耳插件

**Files:**
- Create: `src/core/plugin-system/types.ts`, `src/core/plugin-system/registry.ts`, `src/core/plugin-system/index.ts`
- Create: `src/shell/TopBar.tsx`, `src/shell/StageHost.tsx`, `src/shell/shell.css`
- Create: `src/plugins/ear-trainer/types.ts`, `src/plugins/ear-trainer/presets.ts`, `src/plugins/ear-trainer/question-generator.ts`, `src/plugins/ear-trainer/EarTrainerPlugin.tsx`, `src/plugins/ear-trainer/ear-trainer.css`, `src/plugins/ear-trainer/index.ts`
- Create: `src/App.tsx`, `src/main.tsx`
- Test: `src/plugins/ear-trainer/__tests__/ear-trainer.test.tsx`

**Interfaces:**
- Consumes: `core/music-theory`, `core/audio-engine`, `core/input-service`, `core/stats-adaptive`, `core/widgets`
- Produces: `MusicPluginDefinition`, `PluginContext`, `earTrainerPlugin`, `App`

- [ ] **Step 1: 编写练耳插件与宿主集成失败测试（零弹窗直入首题、`immediate` 与 `next-question` 参数分级生效、开启“提示根音”时同时按下含根音完整和弦智能吸收根音判对、答错进入自由试弹与 AB 对比态）**
- [ ] **Step 2: 运行 `pnpm test` 确认 RED**
- [ ] **Step 3: 实现插件系统、宿主顶栏/主舞台与 `ear-trainer` 全功能插件**
- [ ] **Step 4: 运行 `pnpm test` 与 `pnpm run typecheck` 确认 GREEN 并提交中文 commit**

---

### Task 7: 全分支独立代码审查、Windows 桌面端真机冒烟测试、文档完善与推送

**Files:**
- Modify/Create: `README.md`

- [ ] **Step 1: 运行 `pnpm test`、`pnpm run typecheck`、`pnpm run build` 与 `pnpm run smoke:electron` 验证桌面窗口真实启动并挂载成功**
- [ ] **Step 2: 调用独立 `research` 子代理对全分支进行架构与边界代码审查，如有 Critical/Important 缺陷按 TDD 修复**
- [ ] **Step 3: 编写中文 `README.md`（启动指南、自定义音源目录说明、新增插件教程），校验 `GEMINI.md` 处于 Ignored 状态，并推送全部提交至 `origin/main`**
