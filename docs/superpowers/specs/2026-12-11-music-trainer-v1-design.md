# MusicTrainer V1 架构设计文档

> **文档状态**：已确认 (Approved)  
> **创建日期**：2026-12-11  
> **目标平台**：Windows 10 / 11（64 位桌面端优先，核心架构保留跨端至 Android 的能力）  
> **技术栈**：TypeScript + React + Vite + Electron + VexFlow + Web Audio API + Web MIDI API

---

## 1. 项目意图与核心理念（Intent & Why）

### 1.1 背景与痛点
音乐与乐理学习（尤其是练耳、识谱、指板熟悉度、节奏感培养）需要大量高频、可量化、带即时反馈的练习。日常练习中，不同方向的训练往往分散在各种独立的网页、App 或工具里，数据不互通、交互不统一，很难围绕个人主修乐器（**钢琴 + 电吉他**）形成连贯的训练闭环。

### 1.2 核心设计哲学：“一切皆插件”
借鉴“基础底座 + 独立插件”的微内核架构思想：
* **底座（Core + Shell）**只提供**与具体题型无关**的通用音乐基础设施：乐理计算大脑、真实采样音频引擎与电吉他音箱效果链、高精度节拍器、MIDI/键盘输入总线、可自由拼装的音乐交互组件（积木）、本地存储与弱项自适应算法，以及轻量插件宿主。
* **练习插件（Plugins）**只关心一件事：**“用什么规则出题、如何把积木摆上主舞台、以及怎么判分”**。
* 新增、修改或删除任何一个练习插件，**绝对不会影响底座和其他插件**；底座自身也遵循“同级零耦合、单向依赖底层标准、按需渐进扩展”的原则。

---

## 2. 目标、非目标与反目标（Goals, Non-Goals & Anti-Goals）

### 2.1 V1 目标（Goals）
1. **构建高内聚、低耦合的底座六大核心模块**：乐理内核、真实多采样与电吉他 Cab IR 音频引擎 + 节拍器底层、MIDI/键盘输入服务、布局解耦的音乐 UI 积木库、持久化与弱项自适应算法、插件宿主与流式配置系统。
2. **打造无打断的“流式刷题”体验**：
   * 顶部常驻音色与全局开关，切换音色（钢琴 / 电吉他清音 / 过载 / 失真）**当场生效**；
   * 难度与题库参数常驻可调、自动持久化，修改后**无缝顺延到下一题生效**，全程不弹确认窗打断练习心流。
3. **落地首发验证插件 `ear-trainer`（综合练耳插件）**：
   * 覆盖单音、音程、和弦（含电吉他强五和弦）听辨；
   * 将**选项按钮、滑动渐变钢琴窗（含外接 MIDI）、滑动渐变吉他指板、五线谱同步联觉、答后自由试弹 AB 对比**全部串联起来，在真实练耳场景下把底座每个模块都彻底测通。

### 2.2 V1 非目标（Non-Goals）
* **暂不打包 Android 安装包**：V1 聚焦 Windows 桌面端稳定性与 MIDI/音频表现，但持久化层通过 `IStorageAdapter` 接口与桌面文件系统隔离，后续只需接入 Capacitor 适配器即可将 95% 以上代码复用到 Android。
* **暂不做账号体系与云端同步**：V1 全部设置与错题统计保存在本地用户目录。
* **暂不内置独立专项插件**：诸如“各调号五线谱速读插件”“指板音名速认插件”“节奏听写插件”留作 V2+ 插件增量接入，但其依赖的五线谱、指板与节拍器底层在 V1 全部建设完毕。

### 2.3 反目标 / 绝对禁止的形态（Anti-Goals）
* **严禁使用生硬电子合成音**：禁止用纯正弦波/方波振荡器充当钢琴或吉他音色；必须使用真实乐器录音多采样（配合真音箱脉冲响应处理过载/失真）。
* **严禁锁死 UI 分区**：底座绝不允许把主舞台写死成“上面固定题目区、下面固定作答区”，UI 组件也绝不允许依赖自己被放置在页面的哪块区域。
* **严禁阻断式设置流程**：绝不在每道题开始前弹出“请确认本次练习设置”对话框。
* **严禁模块网状耦合**：严禁 UI 组件直接导入音频引擎、严禁插件之间互相引用、严禁底层模块反向依赖 React 或上层外壳。

---

## 3. 运行环境与工程约束（Constraints）

* **目标运行环境**：Windows 10 / Windows 11（64 位）。
* **本地工具链**：基于现有 `Node.js (v24)` + `pnpm` + `Git`，不引入额外重型原生编译链（如 Rust/C++ SDK）。
* **版本控制与代码规范**：
  * 每次项目改动均执行 Git 版本控制，commit 与 release 说明以简体中文为主体描述变更内容；
  * `GEMINI.md` 列入 `.gitignore` 绝不提交入库；
  * 代码追求直观可读、低耦合、单向依赖，并辅以清晰的简体中文注释。

---

## 4. 技术方案权衡与最终选型（Approaches & Selection）

| 维度 | 方案一：TypeScript + React + Vite + Electron（**已选定**） | 方案二：TypeScript + React + Tauri（备选未采用） | 方案三：Flutter / Godot 原生自绘（淘汰） |
| :--- | :--- | :--- | :--- |
| **五线谱排版** | 直接复用专业开源矢量乐谱库 **`VexFlow`**（调号、符尾、密集和弦避让、升降号碰撞处理完备） | 同左（使用 `VexFlow`） | 无同级别成熟五线谱排版生态，自行实现成本极高且易画错谱面 |
| **音频与电吉他效果链** | 固定版本 Chromium 内置完整 **`Web Audio API`**（双时钟硬件节拍器、多采样插值、`WaveShaperNode` + `ConvolverNode` Cab IR） | 依赖宿主系统 `WebView2`，不同 Win10/11 版本音频策略存在细微差异风险 | 音频管线需借助第三方 C++ 插件或自行搭建 DSP，采样与卷积开发周期长 |
| **MIDI 硬件支持** | 内置 **`Web MIDI API`**，Electron 主进程可直接静默放行权限，即插即用 | 受限于系统 `WebView2` 对 `Web MIDI` 的支持版本与权限策略 | 需针对 Windows WinMM/CoreMIDI 分别编写原生绑定 |
| **Windows 兼容性** | 自带固定版本内核，任何 64 位 Win10/11 机器表现 100% 一致 | 强依赖系统已安装的微软 `WebView2 Runtime`，精简版系统可能缺失 | 编译产物独立，但需从零配置完整工具链 |
| **环境与包体积** | 现有 `Node.js + pnpm` 直接开干；代价是安装包约 **80~100MB** | 安装包极小（<10MB）；但需安装数 GB 的 Rust 与 MSVC 编译工具链 | 需安装整套 Flutter/Godot SDK |
| **未来 Android 移植** | 隔离 `IStorageAdapter` 后，95% 以上核心与插件代码可直接由 Capacitor 复用 | 同左 | 原生跨端 |

**选型结论**：选定 **方案一（TypeScript + React + Vite + Electron）**。以约 80~100MB 的合理桌面安装包体积，换取最高级别的 Windows 兼容性、零阻拦的 MIDI 硬件支持、专业级 `VexFlow` 五线谱渲染以及对现有电脑工具链的直接复用。

---

## 5. 分层架构、目录结构与解耦铁律（Architecture & Decoupling Rules）

### 5.1 依赖拓扑图

```mermaid
flowchart TB
    Shell["Shell 轻量宿主外壳<br/>(窄顶栏 / 插件切换 / 全局音色与节拍器 / 开放主舞台)"]
    Plugin["Plugins 具体练习插件<br/>(例如: ear-trainer 综合练耳)"]

    subgraph Core["Core 底座核心层 (同级模块绝对零耦合)"]
        PS["plugin-system<br/>插件契约与注册表"]
        Widgets["widgets 音乐视觉积木<br/>(五线谱 / 滑动钢琴窗 / 滑动指板 / 按钮)"]
        Audio["audio-engine 音频与时钟<br/>(多采样 / 电吉他IR / 节拍器)"]
        Input["input-service 输入总线<br/>(Web MIDI / 键盘映射)"]
        Stats["stats-adaptive 统计与自适应<br/>(IStorageAdapter / 错题加权)"]
        Theory["music-theory 乐理计算内核<br/>(音高拼写 / 音程 / 和弦 / 调号)"]
    end

    Electron["Electron 主进程 & Preload 安全桥<br/>(窗口管理 / MIDI 静默放行 / 本地文件读写 IPC)"]

    Shell --> PS
    Shell --> Audio
    Shell --> Input
    Shell --> Stats
    Plugin --> PS
    Plugin --> Widgets
    Plugin --> Theory
    Widgets --> Theory
    Audio --> Theory
    Stats --> Electron
```

> **如何理解这张图中的“无耦合”**：  
> 1. **平级积木互不认识**：`widgets` 里的钢琴窗和 `audio-engine` 之间没有任何连线——你点击琴键时，钢琴组件只触发回调函数“某个音被按下了”，由外层的插件或宿主决定要不要调用 `audio-engine` 发声、用什么音色发声。  
> 2. **插件之间完全隔离**：`plugins/` 下的各个文件夹彼此看不到对方。  
> 3. **单向依赖底层的“通用语言”**：所有模块只认识 `music-theory` 定义的音高、音程和和弦标准数据结构，底层绝不反向引用上层界面。

### 5.2 源码目录结构规划

```text
MusicTrainer/
├── electron/                     # Electron 主进程与 preload 脚本（不放任何乐理或业务逻辑）
│   ├── main.ts                   # 窗口生命周期、自动放行 MIDI/音频权限、IPC 文件存储与音源扫描
│   └── preload.ts                # 通过 contextBridge 暴露安全受控的 window.electronAPI
├── src/
│   ├── core/                     # 【底座核心层】
│   │   ├── music-theory/         # 纯 TS 乐理引擎（无 React、无浏览器 DOM/Audio 依赖，可独立单测）
│   │   ├── audio-engine/         # Web Audio 多采样引擎、电吉他效果链与高精度节拍器
│   │   ├── input-service/        # Web MIDI 热插拔监听与电脑键盘双层快捷键/虚拟琴键映射
│   │   ├── stats-adaptive/       # IStorageAdapter 接口 + Electron/Browser 适配器 + 自适应抽题器
│   │   ├── widgets/              # 布局解耦的 React 音乐 UI 组件库
│   │   └── plugin-system/        # 插件协议类型（MusicPluginDefinition / PluginContext）与注册中心
│   ├── shell/                    # 【轻量宿主外壳】
│   │   ├── TopBar.tsx            # 全局窄顶栏（切插件、全局音色、节拍器胶囊、MIDI 状态灯）
│   │   ├── StageHost.tsx         # 100% 开放式主舞台容器 + 注入 PluginContext
│   │   └── layouts/              # 可选辅助布局模板（如标准问答布局，插件可自由选择用或不用）
│   └── plugins/                  # 【独立插件目录】
│       └── ear-trainer/          # V1 首发综合练耳插件（完全独立自包含）
├── assets/
│   └── samples/                  # 内置真实采样资源（钢琴多采样、电吉他多采样、Cab IR 脉冲文件）
└── docs/
    └── superpowers/specs/        # 架构设计与规格文档
```

### 5.3 三条不可逾越的解耦红线
1. **红线一（组件纯洁性）**：`src/core/widgets/*` 中的任何组件严禁 `import` `audio-engine`、`input-service` 或 `stats-adaptive`。组件只通过 `Props` 接收需要高亮或渲染的乐理数据，通过回调函数（如 `onNoteDown`、`onNoteUp`、`onStaffClick`）向外派发用户交互事件。
2. **红线二（插件隔离性）**：`src/plugins/<A>/*` 严禁引用 `src/plugins/<B>/*` 中的任何文件。插件获取音频、输入、统计、持久化能力的唯一途径是宿主挂载时传入的 `PluginContext`。
3. **红线三（平台抽象性）**：核心层代码严禁直接访问 `window.electronAPI` 或 Node.js `fs`；持久化统一调用注入的 `IStorageAdapter` 实例，以便未来脱离 Electron 在浏览器或 Android Capacitor 环境中运行。

---

## 6. 底座六大核心模块规格与接口定义（Core Module Specifications）

### 6.1 乐理计算内核（`core/music-theory`）

#### 6.1.1 核心痛点解决：记谱拼写与物理音高分离
同一个物理频率（如 MIDI 编号 `66`）在 G 大调中必须写作 `F#4`，在降 G 大调中必须写作 `Gb4`；而在“从 `D4` 往上找大三度”的题里，写 `Gb4` 在五线谱上就是错误的减四度。因此底座用 `SpelledNote` 同时携带物理与拼写两套信息：

```typescript
/** 音名字母（不带升降号） */
export type NoteStep = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

/** 升降号偏移：-2=重降(bb), -1=降(b), 0=还原, 1=升(#), 2=重升(x) */
export type AlterValue = -2 | -1 | 0 | 1 | 2;

/** 兼具乐理拼写与物理 MIDI 音高的标准音符对象 */
export interface SpelledNote {
  step: NoteStep;      // 音名字母
  alter: AlterValue;   // 升降半音数
  octave: number;      // 八度（国际谱记法，中央 C 为 C4，midi = 60）
  midi: number;        // 物理半音编号（0 ~ 127，钢琴 88 键为 21 ~ 108）
}

/** 音程定义 */
export interface IntervalSpec {
  id: string;          // 如 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'
  nameZh: string;      // 中文名称，如 '大三度'
  semitones: number;   // 半音跨度，如 4
  diatonicSteps: number; // 自然音级跨度（用于正确拼写：三度跨 2 个字母，四度跨 3 个）
}

/** 和弦模板定义 */
export interface ChordQualitySpec {
  id: string;          // 如 'maj', 'min', 'dim', 'aug', 'power5', 'sus2', 'sus4', 'dom7', 'maj7', 'min7'
  nameZh: string;      // 如 '大三和弦', '强五和弦 (Power 5)', '属七和弦'
  intervals: string[]; // 相对根音的 IntervalSpec.id 列表，如 ['P1', 'M3', 'P5']
}

/** 调号定义 */
export interface KeySignatureSpec {
  id: string;          // 如 'C_major', 'G_major', 'F_major', 'A_minor'
  tonic: NoteStep;
  tonicAlter: AlterValue;
  mode: 'major' | 'minor';
  fifths: number;      // 五度圈升降数：-7 ~ +7（供 VexFlow 直接使用）
  nameZh: string;      // 如 'G 大调 (1 升)'
}
```

#### 6.1.2 核心规则约定
* **同音异名判题规范**：当用户在练耳题中用**钢琴窗、外接 MIDI 键盘或吉他指板**作答时，系统按物理 `midi`（或在允许跨八度模式下按 `midi % 12` 音级）判定对错，避免因声音完全相同但系统内部默认拼写成 `F#` 还是 `Gb` 导致误判；而在**生成题目**和**渲染五线谱**时，严格依据当前调号与音程度数计算出唯一正确的 `SpelledNote`。
* **常用核心能力函数**：
  * `transposeByInterval(root: SpelledNote, intervalId: string, direction?: 'up' | 'down'): SpelledNote`
  * `buildChord(root: SpelledNote, qualityId: string, inversion?: number): SpelledNote[]`
  * `getScaleNotes(keyId: string, octave?: number): SpelledNote[]`
  * `buildCadenceProgression(keyId: string, baseOctave?: number): SpelledNote[][]`（生成 `I - IV - V - I` 调性建立和弦序列）
  * `midiToDefaultSpelledNote(midi: number, preferFlats?: boolean): SpelledNote`

---

### 6.2 音频与时间引擎（`core/audio-engine`）

#### 6.2.1 真实多采样与防爆音包络
* **多采样映射策略**：每种基础采样库不硬塞 88 个完整音频，而是每隔 2~3 个半音收录一条高保真 `.ogg`/`.wav` 真实录音（例如钢琴覆盖 `A0 ~ C8`，电吉他覆盖 `E2 ~ E6`）。播放任意 `midi` 时，引擎自动选取距离最近的基准采样，通过 `AudioBufferSourceNode.playbackRate = 2 ** ((targetMidi - sampleMidi) / 12)` 进行微幅音高插值。
* **防爆音与平滑止音**：每个发声声部挂载独立 `GainNode`；收到 `stopNote` 或 `stopAll`（切题/重播）时，不直接暴力调用 `source.stop()`，而是执行约 `80ms` 的平滑指数淡出（`exponentialRampToValueAtTime` 至极小值后停止节点），彻底杜绝切换瞬间的“咔哒”爆音与上一题尾音串音。

#### 6.2.2 内置四档音色与电吉他真实物理效果链
为了避免多个“预录制失真单音”直接波形相加产生不自然的刺耳互调失真，电吉他的**过载与失真采用物理上正确的“真实干声/清音多采样汇流 -> 电子管非线形削波 -> 真实音箱 Cab IR 脉冲卷积”效果链**：

```mermaid
flowchart LR
    Src["真实电吉他多采样声部<br/>(多音独立播放与淡出)"] --> Sum["单音/和弦信号总线汇流<br/>(先叠加再失真)"]
    Sum -->|electric-clean| CleanEQ["温暖清音箱体 EQ + 微空间混响"] --> Master["自动响度配平输出"]
    Sum -->|electric-overdrive| ODPre["前级高通收紧 (80Hz)"] --> ODShape["4x 过采样软削波曲线<br/>(WaveShaperNode)"] --> ODIR["真实吉他音箱 Cab IR 卷积<br/>(ConvolverNode)"] --> Master
    Sum -->|electric-distortion| DistPre["前级紧致滤波 (100Hz)"] --> DistShape["4x 过采样高增益削波曲线<br/>(WaveShaperNode)"] --> DistIR["4x12 箱体 Cab IR 卷积<br/>(ConvolverNode)"] --> Master
```

* **四大内置 `InstrumentId`**：
  1. `piano`：开源真实三角钢琴多采样（如 CC-BY/CC0 协议的 Salamander Grand Piano 精选采样集，每 3 个半音取一条 `.ogg` 压缩采样，约 3~4 MB）。
  2. `electric-clean`：开源真实电吉他清音/干声多采样（每 3 个半音取一条 `.ogg` 采样，约 2~3 MB）+ 清音箱体滤波与微空间感。
  3. `electric-overdrive`：真实电吉他采样汇流 + 4x 过采样温暖过载曲线 + 真实音箱 Cab IR 卷积（开源 CC0 脉冲响应文件，约 0.3 MB）。
  4. `electric-distortion`：真实电吉他采样汇流 + 4x 过采样高增益失真曲线 + 4x12 箱体 Cab IR 卷积（约 0.3 MB）。
* **采样包来源、体积控制与仓库托管策略**：
  * 以上内置采样与 Cab IR 总体积严格控制在 **6~10 MB**（采用高音质 `.ogg` 压缩，无需引入 Git LFS，可直接随源码仓库版本化管理，并在根目录 `NOTICE.md` 中完整保留开源音源署名声明），配合 Electron 压缩安装器可使最终 Windows 安装包控制在 **85~100 MB** 目标区间内。
* **响度配平与自定义扩展**：
  * 每个通道末端设置校准好的 `makeupGain`，确保在顶部随时切换钢琴 / 清音 / 过载 / 失真时，主观听感响度基本一致，不炸耳机。
  * 在应用本地用户数据目录（如 `%APPDATA%/MusicTrainer/soundpacks/`）下预留扩展目录：每个子文件夹放置一个 `manifest.json`（声明采样文件名与对应 `midi` 键位）及音频文件，底座启动时自动扫描加载进可选音色列表。

#### 6.2.3 多模式播放与高精度节拍器接口

```typescript
export type BuiltinInstrumentId =
  | 'piano'
  | 'electric-clean'
  | 'electric-overdrive'
  | 'electric-distortion';

export type InstrumentId = BuiltinInstrumentId | (string & {});

/** 和弦与音程的播放方式 */
export type ChordPlayMode =
  | 'block'                // 齐奏（所有音同时响）
  | 'arpeggio-up'          // 从低到高分解（琶音）
  | 'arpeggio-down'        // 从高到低分解
  | 'arpeggio-then-block'; // 先上行分解听一遍，停顿片刻后再齐奏一遍

export interface PlayOptions {
  durationSec?: number;    // 默认发声时长（未传则持续至主动 stopNote，用于钢琴/MIDI 按住不放）
  velocity?: number;       // 力度 0.0 ~ 1.0，默认 0.85
  arpeggioGapSec?: number; // 分解播放时相邻音符的间隔，默认 0.35s
}

export interface IAudioEngine {
  readonly currentInstrument: InstrumentId;
  listInstruments(): Promise<Array<{ id: InstrumentId; label: string; isBuiltin: boolean }>>;
  setInstrument(id: InstrumentId): Promise<void>;
  playNote(midi: number, options?: PlayOptions): string; // 返回声部 voiceId
  stopNote(voiceId: string): void;
  stopAll(): void;
  playChord(midis: number[], mode: ChordPlayMode, options?: PlayOptions): Promise<void>;
  playCadence(chords: number[][], stepGapSec?: number): Promise<void>;
}

/** 高精度节拍器（基于 AudioContext.currentTime Lookahead 调度） */
export interface IMetronomeEngine {
  readonly isRunning: boolean;
  readonly bpm: number;
  readonly beatsPerBar: number;
  start(): void;
  stop(): void;
  setBpm(bpm: number): void; // 范围 30 ~ 240
  setTimeSignature(beatsPerBar: number, beatUnit?: 4 | 8): void;
  /** 订阅每一拍触发（用于顶栏或插件内的视觉闪灯同步） */
  onTick(listener: (tick: { beatIndex: number; isAccent: boolean; audioTime: number }) => void): () => void;
}
```

---

### 6.3 多通道输入服务（`core/input-service`）

* **Web MIDI 直通**：Electron 主进程通过 `session.defaultSession.setPermissionRequestHandler` 与 `setPermissionCheckHandler` 静默放行 `midi` 与 `midiSysex` 权限；服务自动监听 `navigator.requestMIDIAccess()` 的设备热插拔变化，暴露当前连接设备名称列表并派发统一音符事件（支持将 `velocity = 0` 的 `0x90` 消息正确归一化为 `noteOff`）。
* **电脑键盘双层映射**：
  * **全局训练流快捷键**：`Space` 重播当前题、`R` 播放参考音、`Enter` 下一题（若当前处于答对反馈或自由对比态）、数字键 `1~9` 快速选择选项按钮组对应项。
  * **可选虚拟钢琴键盘映射**：如 `Z X C V B N M` 与 `Q W E R T Y U` 两排按键映射为连续音阶（可一键开启/关闭，避免与数字选答案或文本输入冲突；当焦点位于 `<input>` / `<textarea>` / `<select>` 时自动静默让出按键）。

```typescript
export interface NoteInputEvent {
  midi: number;
  velocity: number; // 0 ~ 1
  source: 'midi' | 'keyboard';
  timestamp: number;
}

export interface IInputService {
  getConnectedMidiDevices(): Array<{ id: string; name: string }>;
  onMidiDevicesChange(listener: (devices: Array<{ id: string; name: string }>) => void): () => void;
  onNoteOn(listener: (event: NoteInputEvent) => void): () => void;
  onNoteOff(listener: (event: { midi: number; source: 'midi' | 'keyboard' }) => void): () => void;
  setPianoKeyboardMapEnabled(enabled: boolean): void;
}
```

---

### 6.4 布局解耦的 UI 积木库（`core/widgets`）

所有 UI 积木均采用**响应式容器自适应尺寸**，不依赖绝对坐标，可挂载在插件页面任意区域中：

#### 1. `StaffWidget`（五线谱组件，基于 `VexFlow` SVG）
* **能力与谱号策略**：支持高音谱号（`treble`）、吉他八度低音高音谱号（`treble_8vb`，记谱高八度以匹配吉他 `E2 ~ E5` 音域、避免过多下加线）、低音谱号（`bass`）与大谱表（`grand`，以 `C4` 为界自动分列高低音谱表）；完整渲染 15 种调号；支持单音、音程、密集和弦的自动音符符头避让与临时升降号排列。
* **状态着色**：每个音符可单独指定语义色（`default` 默认黑、`reference` 参考音蓝、`correct` 正确绿、`wrong` 错误红、`active` 正在演奏高亮）。
* **预留反向交互**：当传入 `interactive={true}` 与 `onStaffNoteClick` 时，鼠标在谱面线间移动显示半透明虚影试探音符与对应音名提示，点击后向父级抛出对应的 `SpelledNote`（直接满足未来 V2“在五线谱上点出指定音”的插件需求，且点击映射严格对齐当前谱号如 `treble_8vb` 的实际音高）。

#### 2. `PianoRollWindow`（滑动渐变钢琴窗）
* **视口与渐变遮罩**：渲染标准 88 键（`A0 ~ C8`，`midi 21 ~ 108`）矢量琴键，内部置于可横向拖拽/滚轮平滑滚动的视口中，初始默认聚焦居中于中央 C 附近（`C3 ~ C5`）。
* **边缘尽头自适应遮罩**：左右两端使用 CSS `mask-image` 线性渐变透明淡出；当滚动条到达最左端（露出了 `A0`）或最右端（露出了 `C8`）时，尽头那一侧的淡出遮罩平滑收起至透明消失，确保最边缘的琴键清晰完整不被暗角遮挡。
* **交互与视觉细节**：支持鼠标按住滑奏或点击、触摸拖拽滑动、按键下沉微小位移与阴影动画；键面标签支持三态切换（`'note-name'` 如 `C4` / `'solfege'` 首调唱名如 `1` / `'hidden'` 隐藏）；支持传入 `keyHighlights: Record<number, 'reference' | 'selected' | 'correct' | 'wrong' | 'active'>`。

#### 3. `GuitarFretboardWindow`（滑动渐变吉他指板）
* **几何结构与视角**：采用吉他手最习惯的俯视视角——**最上方为 1 弦（高音细弦），最下方为 6 弦（低音粗弦）**；默认渲染 **`0 ~ 22` 品**，**最左端完整保留 0 品（空弦）独立交互区**（用略粗的琴枕线与 1 品隔开，确保 `E2` 等空弦音可以直接点击）；定音列表 `tuning` 支持参数化（默认标准调弦 `[64, 59, 55, 50, 45, 40]` 即高音 `E4` 到低音 `E2`，未来换降 D 调弦零改动）。
* **同款滑动渐变机制**：横向可拖拽/滚轮平滑滑动，默认定位在 `0 ~ 12` 品；两侧采用与钢琴窗完全一致的自适应渐变透明遮罩（滑至 0 品最左端或 22 品最右端时对应侧遮罩收起）。
* **标示与高亮**：
  * 品丝与经典品记圆点（3、5、7、9、12 双点、15、17、19、21）；
  * **品数标签（0~22）支持显隐切换**（`showFretNumbers`）；
  * 品格音名/音程标签支持切换（`labelMode: 'note-name' | 'interval' | 'hidden'`）；
  * 支持按精确弦品位置 `{ stringIndex, fret }` 高亮（点哪品亮哪品），也支持按 `midi` 音高自动点亮指板上所有同音高位置（用于展示和弦答案或指板参考音）。

#### 4. `OptionGrid` 与 `ControlPills`
* **`OptionGrid`**：自适应网格选项按钮组，内置快捷键角标（`1`、`2`...）、禁用态、选中态、正确绿/错误红反馈态，以及每行可选列数。
* **`ControlPills`**：轻量级常驻参数胶囊与下拉多选芯片，用于插件顶部流式调节参数。

---

### 6.5 存储抽象与弱项自适应算法（`core/stats-adaptive`）

```typescript
/** 跨平台存储抽象（隔离 Electron fs 与未来 Android/Browser 存储） */
export interface IStorageAdapter {
  readJson<T>(namespace: string, key: string): Promise<T | null>;
  writeJson<T>(namespace: string, key: string, value: T): Promise<void>;
}

/** 单个知识点的练习统计记录 */
export interface KnowledgeItemStat {
  itemId: string;           // 如 'interval:M3' 或 'chord:power5'
  attempts: number;         // 总作答次数
  correctCount: number;     // 累计答对次数
  recentOutcomes: boolean[]; // 最近 12 次滑动窗口对错记录
  consecutiveWrong: number; // 当前连续答错次数（答对归零）
  lastPracticedAt: number;  // 上次练习时间戳
}
```

#### 自适应抽题权重公式（`AdaptiveSelector`）
当“弱项自适应”开启时，给定当前激活题库池 $S$ 中的每个知识点 $i$：
1. **未练/低曝光探索加成**：若 `attempts < 3`，给予较高基础探索权重，避免新勾选进题库的条目长期抽不到；
2. **近期错误率与连错加权**：计算近期滑动错误率 $e_i = 1 - \text{recentAccuracy}_i$，权重设为：
   $$w_i = 1 + 4 \cdot e_i + 1.5 \cdot \min(\text{consecutiveWrong}_i, 4)$$
   （错得越频繁、刚连错过的音程/和弦，下次被抽中复习的概率最高可提升至熟练项的 5~10 倍；一旦连续答对，$e_i$ 与 `consecutiveWrong` 快速回落，权重平滑恢复正常。）
3. **防连续重复约束**：记录上一题命中的 `lastItemId`，当候选池大小 $> 1$ 时强制排除与上一题完全相同的 `itemId`（或者在纯随机下也避免连续两题一模一样），保持刷题节奏感。
4. **随时可关闭**：在设置胶囊中切换为“均匀随机”时，所有启用条目等概率抽取，但后台依然静默记录正确率与连对统计。

---

### 6.6 插件宿主协议与无打断流式配置（`core/plugin-system` & `shell`）

```typescript
/** 插件参数元数据：区分“当场生效”与“顺延下一题生效” */
export type SettingEffectTiming = 'immediate' | 'next-question';

export interface PluginSettingDescriptor {
  key: string;
  label: string;
  timing: SettingEffectTiming;
}

/** 宿主向每个插件注入的底座能力上下文 */
export interface PluginContext {
  audio: IAudioEngine;
  metronome: IMetronomeEngine;
  input: IInputService;
  storage: IStorageAdapter;
  stats: IStatsService;
}

/** 所有练习插件必须实现的标准接口 */
export interface MusicPluginDefinition {
  id: string;
  name: string;
  description: string;
  icon?: string;
  render: (props: { context: PluginContext }) => JSX.Element;
}
```

#### 宿主顶栏（`TopBar`）职责边界
顶栏高度紧凑（约 `48px`），**仅负责全局共性控制，绝不干涉下方主舞台布局**：
1. 左侧：当前练习插件下拉切换器（V1 展示 `综合练耳`，同时预留 V2+ 插件占位提示或扩展列表）。
2. 中央：全局音色即时切换胶囊（`钢琴` | `电吉他清音` | `过载` | `失真` + 自定义音源）——**点击即刻切换，重播当前题立即用新音色发声**。
3. 右侧：
   * 全局节拍器快捷胶囊（开关 + BPM 数值微调 + 同步脉冲小灯）；
   * 外接 MIDI 设备状态指示（已连接型号绿灯 / 未检测到灰灯）；
   * 当前插件会话简报（如本次连对数、总正确率）。

---

## 7. V1 首发实战插件：`ear-trainer`（全底座串联练耳插件）

`ear-trainer` 作为底座的第一个“全链路压力测试插件”，将底座的乐理、音色、节拍器、MIDI、五线谱、钢琴窗、指板与自适应统计全部打通：

### 7.1 题型与配置面板（全部常驻顶栏下方轻量化设置条，无弹窗）
参数分为两类，所有改动**实时写入本地存储**，下次启动自动还原：
* **顺延下一题生效（`next-question`）**：
  * **练习模式**：`单音` / `音程` / `和弦`（支持预设难度 `入门` / `进阶` / `全部`，以及展开精细勾选想练的具体音程或和弦，例如单独勾出 `大三度` + `小三度` + `强五和弦` 做专项突破）；
  * **调性/调号**：`固定 C 大调`（默认）/ `常用自然大小调随机` / `全部 15 调随机` / `指定调性`（决定参考终止式 `I-IV-V-I` 的主调、`StaffWidget` 调号及首调唱名锚点；若参考音设为“无参考音”且开启首调唱名，仍以当前选定调性作为唱名锚点）；
  * **音域范围**：如 `C3 ~ C5`（钢琴常用音域）或 `E2 ~ E5`（电吉他常见把位）；
  * **方向与转位（V1 进阶开关）**：`包含下行音程`（默认关闭，仅出上行）、`包含和弦转位`（默认关闭，仅出原位；开启后答案按钮与弱项统计仍归入对应基础音程/和弦性质如 `interval:M3`、`chord:maj`）；
  * **参考音模式**：`主和弦走向 (I-IV-V-I)` / `单音主音 (或 A4 标准音)` / `无参考音 (纯绝对音高)`；
  * **出题策略**：`弱项自适应` / `均匀随机`。
* **当场立即生效（`immediate`）**：
  * **播放方式**：`先分解再齐奏` / `仅分解` / `仅齐奏`（点一下立即用新方式重播当前题）；
  * **作答视图**：`选项按钮` / `钢琴窗 (+MIDI)` / `吉他指板`（哪怕这道题听到一半，切到指板或钢琴窗就能直接用它作答）；
  * **提示根音（音程/和弦乐器作答辅助）**：`开启`（默认）/ `关闭`（控制切换到钢琴窗或吉他指板作答音程/和弦时，是否预先点亮题目的根音作为参考基准）；
  * **五线谱联觉与谱号**：`显示 / 隐藏`（开关）；谱号支持 `自动匹配`（钢琴音色自动用 `grand` 大谱表，电吉他音色自动用 `treble_8vb` 低八度高音谱号）或手动切换；
  * **琴键/指板标注**：`音名` / `唱名或音程` / `隐藏`（以及指板品数显隐）；
  * **答对自动下一题**：`开启 (0.8s 延迟)` / `关闭 (手动切题)`。

### 7.2 主舞台开放式弹性布局示例
* 顶部轻量化参数胶囊条；
* 中部左/主区：**题目控制与反馈卡片**（`▶ 重播题目`、`♫ 听参考音`、当前题号与状态提示；答后出现 `[听我的答案]` 与 `[听正确答案]` 一键 AB 对比按钮、以及 `[下一题 →]`）；
* 中部并排侧区（当开启五线谱联觉时出现）：**`StaffWidget`**，根据当前调号准确渲染参考音与揭晓答案后的红绿对照音符；
* 下部动态作答区（根据“作答视图”按需挂载对应组件）：
  * 选 `选项按钮` 时渲染 `OptionGrid`：
    * **音程 / 和弦模式**：展示各候选音程或和弦名称按钮（支持数字键 `1~9` 快速作答）；
    * **单音模式**：展示**12 个半音音级按钮**（或在“入门调内音”难度下仅展示当前调性的 **7 个自然音级按钮**），按音级 `midi % 12` 判题并记录弱项 `note-pc:<PitchClass>`，快捷键 `1~9, 0, -, =` 对应前 12 项；
  * 选 `钢琴窗` 时渲染 `PianoRollWindow`（鼠标点按或直接按桌面电钢琴 MIDI 键作答）；
  * 选 `吉他指板` 时渲染 `GuitarFretboardWindow`（支持点选品格作答，0 品空弦可点）。

### 7.3 多音题（音程/和弦）在钢琴窗与指板上的交互规则
当用户选择用**钢琴窗/MIDI** 或 **吉他指板** 回答多音题（如听辨一个三和弦）时：
* **提示根音模式（默认开启 vs 关闭）**：
  * **开启时（默认）**：钢琴窗、指板和五线谱预先以蓝色 `reference` 高亮显示本题根音（相当于告诉用户“基准音在这里”），用户只需点击/弹奏**剩余音**（音程点 1 个、三和弦点 2 个、七和弦点 3 个）即可拼出答案，让乐器作答与选项按钮保持相近的相对音程/和弦听辨难度；
  * **关闭时**：不提前透露根音位置，用户需自行根据参考终止式或绝对音高完整弹奏出包含根音在内的全部构成音（音程 2 个、三和弦 3 个、七和弦 4 个）。
* **逐步收集与防误触**：用户每按下或点击一个键/品，发出当前音色的真实声音并标为黄/紫“已选”，显示已收集进度（如 `已选 1 / 2 个剩余音`）；允许在提交前点击已选音将其取消（或点击“清空重选”）；
* **自动判分时机**：当集齐所需音数时自动触发判分（注：电钢琴同时拍下一个和弦时，多个 MIDI `noteOn` 在几十毫秒内先后到达，集齐所需个数后立即判分）；若开启了“提示根音”但用户误将根音又按了一遍，系统可将其作为已确认的根音不重复计入剩余待选计数或允许直接完成组合；
* **判分与统计归因**：
  * **单音题 / 音程题 / 和弦题**：按物理 `midi`（或和弦音级 `midi % 12`）与标准答案比对；无论对错，弱项统计 `AdaptiveSelector` 均按本题所考察的核心知识点 ID（如 `note-pc:G`、`interval:M3`、`chord:maj`）更新熟练度记录；
  * **答后自由试弹对比态**：答错（或关闭了“答对自动切题”）时，题目进入**自由试弹态**——五线谱/钢琴窗/指板同时高亮展示“正确答案（绿）”和“你的错误输入（红）”，此时你可以任意点击琴键、指板或弹 MIDI 琴反复对比听感，点击 `[听我的答案]` / `[听正确答案]` 也可以自动回放刚才的对比，直到按回车/空格或点“下一题”。

---

## 8. 决策归属清单（Decision Ownership）

### 8.1 用户已明确的决策
1. **软件架构**：采用“一切皆插件”的底座 + 插件模式，同级模块零耦合，组件与页面分区完全解耦（主舞台全开放）。
2. **技术路线**：方案一（TypeScript + React + Vite + Electron），优先保证 Windows 10/11 兼容性与 MIDI 权限控制。
3. **乐器与音源**：聚焦钢琴与电吉他；采用真实乐器多采样 + 电吉他物理效果链（清音 / 过载 / 失真），不用木吉他，不用纯电子合成音。
4. **核心积木**：五线谱（含交互预留）、滑动渐变钢琴窗（可隐音名、按键动画）、滑动渐变吉他指板（含可隐藏品数标注）、选项按钮组、MIDI 硬件输入、高精度节拍器底层、自适应弱项抽题。
5. **交互流转**：参数常驻可调并自动顺延到下一题生效，无每题确认弹窗；音色全局随时切换当场生效。
6. **V1 交付范围**：完成全部底座功能模块，并通过 `ear-trainer` 练耳插件串联全部积木完成测试。

### 8.2 架构师补充的工程与体验细节（如有异议可随时调整）
1. **指板视角与 0 品空弦列**：默认采用吉他手习惯的“1 弦在上、6 弦在下”，且最左端完整保留可点击的 `0 品（空弦）` 交互列（标准调弦 `E2 A2 D3 G3 B3 E4` 参数化可改）。
2. **滚动尽头遮罩自动收起**：钢琴窗滑至最左 `A0` 或最右 `C8`、指板滑至 `0 品` 或 `22 品` 时，自动收起尽头一侧的透明渐变暗角，避免边缘键位发暗影响点击。
3. **练耳题库加入强五和弦（Power Chord `5`）**：针对电吉他实战需求，将强五和弦纳入和弦题库并配合过载/失真音色训练。
4. **四档音色自动响度配平**：在音频输出总线对清音、过载、失真和钢琴做增益配平，确保切音色重播时音量平稳不刺耳。
5. **答对自动推进与答错 AB 试弹**：默认开启“答对延迟 0.8s 自动下一题”（可一键关掉），答错自动停在当前题提供 `[听我的答案]` / `[听正确答案]` AB 对比并开放琴键/指板自由试弹。
6. **谱号随乐器自动适配**：五线谱联觉开启时，钢琴音色默认采用大谱表（`grand`），电吉他音色默认采用更贴合 `E2~E5` 把位的低八度高音谱号（`treble_8vb`），也可手动切换。
7. **音程/和弦在琴键/指板作答时的“提示根音”开关（待用户最终拍板确认）**：默认开启提示根音（预设蓝色参考基准音，用户只需弹出剩余音），以保持与“选项按钮”相近的相对听辨难度；如需挑战全盲听推算所有音高，可一键关闭。
8. **开源真实采样精选打包策略（待用户最终拍板确认）**：采用 CC0/CC-BY 开源协议的精选压缩 `.ogg` 钢琴与电吉他多采样 + CC0 Cab IR 文件（合计约 6~10 MB 直接入库并附 `NOTICE.md` 署名），将 Windows 安装包稳控在 85~100 MB 目标区间。
