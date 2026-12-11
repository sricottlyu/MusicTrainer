[简体中文](#简体中文) | [English](#english)

<a id="简体中文"></a>

# MusicTrainer V1 架构设计文档

> **文档状态**：已确认  
> **创建日期**：2026-12-11  
> **目标平台**：Windows 10 / 11（64 位桌面端优先，核心架构保留跨端至 Android 的能力）  
> **技术栈**：TypeScript + React + Vite + Electron + VexFlow + Web Audio API + Web MIDI API

---

## 1. 项目意图与核心理念

### 1.1 背景与痛点
音乐与乐理学习（尤其是练耳、识谱、指板熟悉度、节奏感培养）需要大量高频、可量化、带即时反馈的练习。日常练习中，不同方向的训练往往分散在各种独立的网页、软件或小工具里，数据不互通、交互不统一，很难围绕个人主修乐器（**钢琴 + 电吉他**）形成连贯的训练闭环。

### 1.2 核心设计哲学：“一切皆插件”
借鉴“基础底座 + 独立插件”的微内核架构思想：
* **底座**只提供**与具体题型无关**的通用音乐基础设施：乐理计算内核、真实采样音频引擎与电吉他音箱效果链、高精度节拍器、MIDI/键盘输入总线、可自由拼装的音乐交互组件（积木）、本地存储与弱项自适应算法，以及轻量插件宿主。
* **练习插件**只关心一件事：**“用什么规则出题、如何把积木摆上主舞台、以及怎么判分”**。
* 新增、修改或删除任何一个练习插件，**绝对不会影响底座和其他插件**；底座自身也遵循“同级零耦合、单向依赖底层标准、按需渐进扩展”的原则。

---

## 2. 目标、非目标与反目标

### 2.1 V1 目标
1. **构建高内聚、低耦合的底座六大核心模块**：乐理内核、真实多采样与电吉他箱体脉冲（Cab IR）音频引擎 + 节拍器底层、MIDI/键盘输入服务、布局解耦的音乐界面积木库、持久化与弱项自适应算法、插件宿主与流式配置系统。
2. **打造无打断的“流式刷题”体验**：
   * 顶部常驻音色与全局开关，切换音色（钢琴 / 电吉他清音 / 过载 / 失真）**当场生效**；
   * 难度与题库参数常驻可调、自动持久化，修改后**无缝顺延到下一题生效**，全程不弹确认窗打断练习心流。
3. **落地首发验证插件 `ear-trainer`（综合练耳插件）**：
   * 覆盖单音、音程、和弦（含电吉他强五和弦）听辨；
   * 将**选项按钮、滑动渐变钢琴窗（含外接 MIDI）、滑动渐变吉他指板、五线谱同步联觉、答后自由试弹对比**全部串联起来，在真实练耳场景下把底座每个模块都彻底测通。

### 2.2 V1 非目标
* **暂不打包 Android 安装包**：V1 聚焦 Windows 桌面端稳定性与 MIDI/音频表现，但持久化层通过 `IStorageAdapter` 接口与桌面文件系统隔离，后续只需接入 Capacitor 适配器即可将 95% 以上代码复用到 Android。
* **暂不做账号体系与云端同步**：V1 全部设置与错题统计保存在本地用户目录。
* **暂不内置独立专项插件**：诸如“各调号五线谱速读插件”“指板音名速认插件”“节奏听写插件”留作 V2+ 插件增量接入，但其依赖的五线谱、指板与节拍器底层在 V1 全部建设完毕。

### 2.3 反目标与禁止形态
* **严禁使用生硬电子合成音**：禁止用纯正弦波/方波振荡器充当钢琴或吉他音色；必须使用真实乐器录音多采样（配合真音箱脉冲响应处理过载/失真）。
* **严禁锁死页面分区**：底座绝不允许把主舞台写死成“上面固定题目区、下面固定作答区”，UI 组件也绝不允许依赖自己被放置在页面的哪块区域。
* **严禁阻断式设置流程**：绝不在每道题开始前弹出“请确认本次练习设置”对话框。
* **严禁模块网状耦合**：严禁 UI 组件直接导入音频引擎、严禁插件之间互相引用、严禁底层模块反向依赖 React 或上层外壳。

---

## 3. 运行环境与工程约束

* **目标运行环境**：Windows 10 / Windows 11（64 位）。
* **本地工具链**：基于现有 `Node.js (v24)` + `pnpm` + `Git`，不引入额外重型原生编译链（如 Rust/C++ SDK）。
* **版本控制与代码规范**：
  * 每次项目改动均执行 Git 版本控制，commit、release 与 Markdown 文档严格按双语规范编写；
  * `GEMINI.md` 列入 `.gitignore` 绝不提交入库；
  * 代码追求直观可读、低耦合、单向依赖，并辅以清晰的简体中文注释。

---

## 4. 技术方案权衡与最终选型

| 维度 | 方案一：TypeScript + React + Vite + Electron（**已选定**） | 方案二：TypeScript + React + Tauri（备选未采用） | 方案三：Flutter / Godot 原生自绘（淘汰） |
| :--- | :--- | :--- | :--- |
| **五线谱排版** | 直接复用专业开源矢量乐谱库 **`VexFlow`**（调号、符尾、密集和弦避让、升降号碰撞处理完备） | 同左（使用 `VexFlow`） | 无同级别成熟五线谱排版生态，自行实现成本极高且易画错谱面 |
| **音频与电吉他效果链** | 固定版本 Chromium 内置完整 **`Web Audio API`**（双时钟硬件节拍器、多采样插值、`WaveShaperNode` + `ConvolverNode` Cab IR） | 依赖宿主系统 `WebView2`，不同 Win10/11 版本音频策略存在细微差异风险 | 音频管线需借助第三方 C++ 插件或自行搭建 DSP，采样与卷积开发周期长 |
| **MIDI 硬件支持** | 内置 **`Web MIDI API`**，Electron 主进程可直接静默放行权限，即插即用 | 受限于系统 `WebView2` 对 `Web MIDI` 的支持版本与权限策略 | 需针对 Windows 原生音频接口分别编写绑定 |
| **Windows 兼容性** | 自带固定版本内核，任何 64 位 Win10/11 机器表现 100% 一致 | 强依赖系统已安装的微软 `WebView2 Runtime`，精简版系统可能缺失 | 编译产物独立，但需从零配置完整工具链 |
| **环境与包体积** | 现有 `Node.js + pnpm` 直接开干；代价是安装包约 **80~100MB** | 安装包极小（<10MB）；但需安装数 GB 的 Rust 与 MSVC 编译工具链 | 需安装整套 Flutter/Godot SDK |
| **未来 Android 移植** | 隔离 `IStorageAdapter` 后，95% 以上核心与插件代码可直接由 Capacitor 复用 | 同左 | 原生跨端 |

**选型结论**：选定 **方案一（TypeScript + React + Vite + Electron）**。以约 80~100MB 的合理桌面安装包体积，换取最高级别的 Windows 兼容性、零阻拦的 MIDI 硬件支持、专业级 `VexFlow` 五线谱渲染以及对现有电脑工具链的直接复用。

---

## 5. 分层架构、目录结构与解耦铁律

### 5.1 依赖拓扑图

```mermaid
flowchart TB
    Shell["轻量宿主外壳<br/>(窄顶栏 / 插件切换 / 全局音色与节拍器 / 开放主舞台)"]
    Plugin["具体练习插件<br/>(例如: 综合练耳插件)"]

    subgraph Core["底座核心层 (同级模块绝对零耦合)"]
        PS["plugin-system<br/>插件契约与注册表"]
        Widgets["widgets 音乐视觉积木<br/>(五线谱 / 滑动钢琴窗 / 滑动指板 / 按钮与紧凑控件)"]
        Audio["audio-engine 音频与时钟<br/>(多采样 / 电吉他效果链 / 节拍器)"]
        Input["input-service 输入总线<br/>(Web MIDI / 键盘映射)"]
        Stats["stats-adaptive 统计与自适应<br/>(存储抽象 / 错题加权)"]
        Theory["music-theory 乐理计算内核<br/>(音高拼写 / 音程 / 和弦 / 调号)"]
    end

    Electron["Electron 主进程与安全预加载桥<br/>(窗口管理 / MIDI 静默放行 / 本地文件读写)"]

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

### 5.2 源码目录结构规划

```text
MusicTrainer/
├── electron/                     # Electron 主进程与 preload 脚本（不放任何乐理或业务逻辑）
│   ├── main.ts                   # 窗口生命周期、自动放行 MIDI/音频权限、本地文件存储与音源扫描
│   └── preload.ts                # 通过 contextBridge 暴露安全受控的 window.electronAPI
├── src/
│   ├── core/                     # 【底座核心层】
│   │   ├── music-theory/         # 纯 TS 乐理引擎（无 React、无浏览器 DOM/Audio 依赖，可独立单测）
│   │   ├── audio-engine/         # Web Audio 多采样引擎、电吉他效果链与高精度节拍器
│   │   ├── input-service/        # Web MIDI 热插拔监听与电脑键盘双层快捷键/虚拟琴键映射
│   │   ├── stats-adaptive/       # IStorageAdapter 接口 + 本地/桥接适配器 + 自适应抽题器
│   │   ├── widgets/              # 布局解耦的 React 音乐 UI 组件库
│   │   └── plugin-system/        # 插件协议类型与注册中心
│   ├── shell/                    # 【轻量宿主外壳】
│   │   ├── TopBar.tsx            # 全局单行窄顶栏（切插件、全局音色、节拍器胶囊、MIDI 状态灯）
│   │   └── StageHost.tsx         # 100% 开放式主舞台容器 + 注入 PluginContext
│   └── plugins/                  # 【独立插件目录】
│       └── ear-trainer/          # V1 首发综合练耳插件（完全独立自包含）
├── public/
│   └── samples/                  # 内置真实采样资源（钢琴多采样、电吉他多采样、箱体 Cab IR 脉冲文件）
└── docs/
    └── superpowers/specs/        # 架构设计与规格文档
```

### 5.3 三条不可逾越的解耦红线
1. **红线一（组件纯洁性）**：`src/core/widgets/*` 中的任何组件严禁 `import` `audio-engine`、`input-service`、`stats-adaptive`、`shell` 或 `plugins`。组件只通过 `Props` 接收需要高亮或渲染的乐理数据，通过回调函数（如 `onNoteDown`、`onNoteUp`、`onStaffNoteClick`）向外派发用户交互事件。
2. **红线二（插件隔离性）**：`src/plugins/<A>/*` 严禁引用 `src/plugins/<B>/*` 中的任何文件。插件获取音频、输入、统计、持久化能力的唯一途径是宿主挂载时传入的 `PluginContext`。
3. **红线三（平台抽象性）**：核心层与插件代码严禁直接访问 `window.electronAPI` 或 Node.js `fs`；持久化统一调用注入的 `IStorageAdapter` 实例，以便未来脱离 Electron 在浏览器或 Android Capacitor 环境中运行。

---

## 6. 底座六大核心模块规格与接口定义

### 6.1 乐理计算内核（`core/music-theory`）

#### 6.1.1 记谱拼写与物理音高分离
同一个物理频率（如 MIDI 编号 `66`）在 G 大调中必须写作 `F#4`，在降 G 大调中必须写作 `Gb4`。因此底座用 `SpelledNote` 同时携带物理与拼写两套信息：

```typescript
/** 音名字母（不带升降号） */
export type NoteStep = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';

/** 升降号偏移：-2=重降, -1=降, 0=还原, 1=升, 2=重升 */
export type AlterValue = -2 | -1 | 0 | 1 | 2;

/** 兼具乐理拼写与物理 MIDI 音高的标准音符对象 */
export interface SpelledNote {
  step: NoteStep;      // 音名字母
  alter: AlterValue;   // 升降半音数
  octave: number;      // 八度（中央 C 为 C4，midi = 60）
  midi: number;        // 物理半音编号（0 ~ 127）
}
```

#### 6.1.2 核心规则约定
* **同音异名判题规范**：当用户在练耳题中用**钢琴窗、外接 MIDI 键盘或吉他指板**作答时，系统按物理 `midi`（或和弦模式按音级集合 `midi % 12`）判定对错；而在**生成题目**和**渲染五线谱**时，严格依据当前调号与音程度数计算出唯一正确的 `SpelledNote`，并在需要抵消调号升降时显式返回还原号 `'n'`。
* **常用核心能力**：`transposeByInterval`、`buildChord`（含电吉他强五和弦 `power5` 与转位）、`getScaleNotes`、`getRequiredAccidentalForKey`、`getSolfegeLabel`、`buildCadenceProgression`（`I-IV-V-I` 终止式）。

---

### 6.2 音频与时间引擎（`core/audio-engine`）

#### 6.2.1 真实多采样与防爆音包络
* **多采样映射策略**：每隔 2~3 个半音收录一条高保真真实录音（`.ogg`/`.mp3`），播放任意 `midi` 时选取距离最近的基准采样，通过 `playbackRate = 2 ** ((targetMidi - sampleMidi) / 12)` 微幅插值。
* **防爆音与平滑止音**：每个发声声部挂载独立 `GainNode`；收到 `stopNote` 或 `stopAll` 时执行约 `80ms` 的平滑指数淡出，彻底杜绝切换瞬间的爆音与串音；同时通过递增世代号 `playbackGeneration` 立即作废未发声的分解音排程定时器。

#### 6.2.2 内置四档音色与电吉他真实物理效果链

```mermaid
flowchart LR
    Src["真实电吉他多采样声部<br/>(多音独立播放与淡出)"] --> Sum["单音与和弦信号总线汇流<br/>(先叠加再失真)"]
    Sum -->|清音档| CleanEQ["温暖清音箱体滤波"] --> Master["自动响度配平输出"]
    Sum -->|过载档| ODPre["前级高通收紧"] --> ODShape["四倍过采样软削波曲线"] --> ODIR["真实音箱脉冲响应卷积"] --> Master
    Sum -->|失真档| DistPre["前级紧致滤波"] --> DistShape["四倍过采样高增益削波曲线"] --> DistIR["四十二寸箱体脉冲卷积"] --> Master
```

* **四大内置音色**：`piano`（三角钢琴）、`electric-clean`（电吉他清音）、`electric-overdrive`（电吉他过载）、`electric-distortion`（电吉他失真），总内置采样与脉冲文件控制在约 6~10 MB（附 `NOTICE.md` 署名）。
* **自定义扩展**：支持在 `%APPDATA%/MusicTrainer/soundpacks/` 下按标准目录与 `manifest.json` 扩展新音色。
* **高精度节拍器**：基于 `AudioContext.currentTime` 前瞻调度（Lookahead Scheduler，25ms 轮询提前排程 100ms 脉冲），支持 `30~240 BPM`、拍号重音区分及视觉闪灯订阅。

---

### 6.3 多通道输入服务（`core/input-service`）

* **Web MIDI 直通**：Electron 主进程静默放行 `midi` 与 `midiSysex` 权限；自动监听热插拔，将 `0x90` 零力度消息正确归一化为 `noteOff`。
* **电脑键盘双层映射**：训练流快捷键（`Space` 重播、`R` 参考音、`Enter` 下一题、`1~9` 快选）+ 可开关的虚拟钢琴键盘映射（过滤长按 `repeat`，并在聚焦输入框时自动避让）。

---

### 6.4 布局解耦的 UI 积木库（`core/widgets`）

1. **`StaffWidget`（五线谱组件）**：基于 `VexFlow` SVG 自适应渲染；支持 `treble`、`treble_8vb`（吉他低八度高音谱号）、`bass` 与 `grand`（大谱表）；支持单音符状态着色及 `interactive` 点击落音。
2. **`PianoRollWindow`（滑动渐变钢琴窗）**：88 键矢量渲染、平滑横向滚动、左右尽头渐变遮罩自动收起、立体按键动画、键面 `音名 / 首调唱名 / 隐藏` 三态切换。
3. **`GuitarFretboardWindow`（滑动渐变吉他指板）**：1 弦在上、6 弦在下，参数化定音（默认标准调弦 `E2~E4`），`0~22` 品横向滑动 + 同款尽头渐变遮罩自动收起；最左侧完整保留 **0 品空弦列**；支持品数显隐与全指板同音高亮。
4. **`OptionGrid` & 紧凑工具栏控件**：选项按钮网格；以及区分主次层级的 `SegmentedPills`（`primary` / `subtle`）、节省横向空间的 `CompactSelect`（紧凑下拉选择器）和 `ToggleChip`（单键状态开关芯片）。

---

### 6.5 存储抽象与弱项自适应算法（`core/stats-adaptive`）

* **`IStorageAdapter`**：隔离 Electron IPC 与浏览器/移动端存储实现。
* **`AdaptiveSelector`**：对未练满 3 次的低曝光项赋予冷启动探索加成，对近期错误率高或连错条目动态提权；候选池大于 1 时自动排除上一题以防连续重复，候选池等于 1 时安全放行该唯一项。

---

### 6.6 插件宿主协议与流式配置（`core/plugin-system` & `shell`）

* 顶部单行窄顶栏仅管全局共性控制（插件切换、四档音色即时切换、节拍器、键盘琴键开关、MIDI 状态、连对/正确率）；下方 100% 开放主舞台交由插件自由排版。
* 参数严格区分 `immediate`（当场生效）与 `next-question`（顺延至下一题无缝生效），自动持久化，零确认弹窗。

---

## 7. V1 首发实战插件：`ear-trainer`

### 7.1 结构化两行常驻工具栏
* **第 1 行（出题参数，顺延下一题生效）**：
  * 左侧主控：`题型`（`单音` / `音程` / `和弦`）、`难度`（`入门` / `进阶` / `全部` / `自选`）、`调性`下拉框、`音域`下拉框、`参考音`下拉框（`I-IV-V-I 走向` / `主音` / `标准音 A4` / **`关闭`**）；
  * 右侧开关芯片：`弱项自适应`、以及按题型显示的 `含下行音程` / `含和弦转位`。
* **第 2 行（交互参数，当场立即生效）**：
  * 左侧主控：`作答`（`选项按钮` / `钢琴窗 (+MIDI)` / `吉他指板`）、`播法`（`分解+齐奏` / `仅分解` / `仅齐奏`）、`键/品标注`下拉框；
  * 右侧开关芯片：`提示根音`、`五线谱联觉`、`显示品数`、`答对自动下一题`。

### 7.2 判分与自由试弹对比
* **提示根音机制**：在钢琴窗或吉他指板作答音程/和弦时，默认高亮蓝色基准根音，用户只需弹出剩余音；若用户顺手连同根音一起拍下完整和弦，系统会智能吸收重复根音并不占用剩余槽位。
* **自由试弹对比态**：答错或关闭自动下一题时停留在反馈态，提供 `[听我的答案]` 与 `[听正确答案]` 一键对比，同时开放钢琴窗、MIDI 真琴与吉他指板自由试弹不重复计分。

---

## 8. 决策归属清单

### 8.1 用户已明确的决策
1. 采用“一切皆插件”底座 + 插件架构，模块同级零耦合，组件与页面分区完全解耦。
2. 技术路线选定方案一（TypeScript + React + Vite + Electron）。
3. 乐器聚焦钢琴与电吉他（清音 / 过载 / 失真），采用真实多采样与真实音箱脉冲效果链，不用木吉他与纯电子合成音。
4. 底座核心积木涵括五线谱、滑动渐变钢琴窗、带品数显隐的滑动渐变吉他指板、选项按钮与紧凑控件、MIDI 输入、高精度节拍器与弱项自适应抽题。
5. 参数采用无打断两行流式工具栏，参考音禁用项命名为“关闭”，音色当场切换、出题参数顺延下一题生效。

### 8.2 架构师补充的工程与体验细节
1. 指板视角采用 1 弦在上、6 弦在下，最左侧完整保留可点击的 0 品（空弦）交互列。
2. 钢琴窗与指板滑到左右尽头时自动收起尽头侧透明渐变遮罩，避免边缘键位发暗。
3. 和弦题库加入电吉他常用的强五和弦（`power5`），四档音色输出端自动响度配平。
4. 五线谱谱号随当前乐器自动匹配（钢琴用大谱表，电吉他用 `treble_8vb`），并保留手动谱号切换。
5. 多音题乐器作答默认开启提示根音并智能吸收并发按下的重复根音，答对默认 0.8 秒自动推进、答错停留供自由试弹对比。

---

<a id="english"></a>

# MusicTrainer V1 Architecture Design Specification

> **Status**: Approved  
> **Created**: 2026-12-11  
> **Target Platform**: Windows 10 / 11 (64-bit desktop first; core architecture ready for future Android port)  
> **Tech Stack**: TypeScript + React + Vite + Electron + VexFlow + Web Audio API + Web MIDI API

---

## 1. Intent & Core Philosophy

### 1.1 Background & Problem
Music and music-theory study (ear training, sight-reading, fretboard fluency, and rhythm accuracy) demands high-frequency, measurable practice with instant feedback. Existing tools scatter these drills across disconnected websites and apps, making it hard to build a cohesive routine centered around a learner's primary instruments (**piano + electric guitar**).

### 1.2 "Everything Is a Plugin" Micro-Kernel Philosophy
* **The Core + Host Shell** provides only exercise-agnostic musical infrastructure: a pure music-theory calculation kernel, a real multi-sampled audio engine with electric-guitar cabinet impulse response (Cab IR) processing, a high-precision metronome, a Web MIDI / keyboard input bus, layout-agnostic musical UI widgets, local persistence with adaptive weakness tracking, and a lightweight plugin host.
* **Practice Plugins** focus strictly on **how questions are generated, how UI widgets are arranged on the open stage, and how answers are graded**.
* Adding, editing, or removing any plugin never affects the core or sibling plugins, while the core itself enforces zero sibling coupling and strict unidirectional dependencies.

---

## 2. Goals, Non-Goals & Anti-Goals

### 2.1 V1 Goals
1. **Build the six decoupled core modules**: music-theory kernel, real multi-sample & electric guitar Cab IR audio engine + metronome, MIDI/keyboard input service, layout-decoupled musical UI widget library, persistence & adaptive selector, and plugin host with streaming configuration.
2. **Deliver an uninterrupted "streaming practice" flow**:
   * Persistent top-bar tone switcher (`Piano` / `Electric Clean` / `Overdrive` / `Distortion`) takes effect **immediately**;
   * Difficulty and question-pool settings remain visible and auto-saved, taking effect seamlessly on the **next question** without blocking popups.
3. **Ship the flagship verification plugin `ear-trainer`**:
   * Supports single-note, interval, and chord recognition (including electric guitar power chords);
   * Exercises **option grids, scrollable edge-faded piano roll (with MIDI), scrollable edge-faded guitar fretboard, synchronized staff view, and post-answer free-play A/B comparison** end-to-end.

### 2.2 V1 Non-Goals
* **No Android package in V1**: V1 prioritizes Windows desktop compatibility and MIDI permissions, while isolating persistence behind `IStorageAdapter` so >95% of core and plugin code can later ship on Android via Capacitor.
* **No cloud accounts or cross-device sync**: All preferences and adaptive statistics are stored locally in user data directories.
* **No separate standalone plugins for sight-reading, fretboard-only drills, or rhythm dictation in V1**: Left for V2+, while all underlying widgets and clock modules are completed in V1.

### 2.3 Anti-Goals
* **No raw electronic oscillator tones**: Never substitute raw sine/square synthesizers for piano or guitar tones; real multi-samples and real Cab IRs are mandatory.
* **No hardcoded stage partitions**: The host must never lock plugins into fixed top/bottom regions, and UI widgets must stay independent of where they are mounted.
* **No blocking pre-question setup dialogs**.
* **No cyclic or cross-module coupling**: UI widgets must never import the audio engine directly; plugins must never import sibling plugins; core modules must never depend on React or the host shell.

---

## 3. Runtime Environment & Engineering Constraints

* **Target OS**: Windows 10 / Windows 11 (64-bit).
* **Toolchain**: Built on existing `Node.js (v24)` + `pnpm` + `Git`, avoiding heavy native toolchains such as Rust or MSVC SDKs.
* **Version Control & Standards**:
  * All changes are versioned in Git with strict bilingual commits, releases, and Markdown documentation;
  * `GEMINI.md` stays in `.gitignore` and is never committed;
  * Code prioritizes clarity, low coupling, unidirectional dependencies, and clean documentation.

---

## 4. Technical Approaches & Selection

| Dimension | Option 1: TypeScript + React + Vite + Electron (**Selected**) | Option 2: TypeScript + React + Tauri | Option 3: Flutter / Godot |
| :--- | :--- | :--- | :--- |
| **Staff Engraving** | Uses battle-tested **`VexFlow`** SVG engraving (key signatures, beaming, chord collision avoidance) | Same (`VexFlow`) | No comparable engraving library; custom layout is error-prone |
| **Audio & Guitar FX** | Bundled Chromium **`Web Audio API`** (lookahead metronome, pitch interpolation, `WaveShaperNode` + `ConvolverNode` Cab IR) | Relies on host `WebView2`, risking OS version variance | Requires custom DSP or C++ audio bindings |
| **Web MIDI** | Built-in **`Web MIDI API`** silently authorized by Electron main process | Subject to `WebView2` permission/version quirks | Requires platform-specific native MIDI bindings |
| **Windows Compatibility** | Consistent bundled runtime across 64-bit Win10/11 machines | Depends on pre-installed `WebView2 Runtime` | Standalone binary, heavy SDK setup |
| **Toolchain & Size** | Uses existing `Node.js + pnpm`; installer ~**80–100 MB** | Small (<10 MB), but requires multi-GB Rust/MSVC toolchain | Requires full Flutter/Godot SDK |
| **Future Android Port** | >95% code reusable via Capacitor once `IStorageAdapter` is swapped | Same | Native cross-platform |

**Decision**: Selected **Option 1 (TypeScript + React + Vite + Electron)** for rock-solid Windows compatibility, silent MIDI hardware access, `VexFlow` notation fidelity, and zero extra toolchain setup.

---

## 5. Layered Architecture, Directory Tree & Decoupling Rules

### 5.1 Dependency Topology

```mermaid
flowchart TB
    Shell["Lightweight Host Shell<br/>(Compact TopBar / Plugin Switcher / Global Tones & Metronome / Open Stage)"]
    Plugin["Practice Plugins<br/>(e.g. Ear Trainer Plugin)"]

    subgraph Core["Core Layer (Zero Sibling Coupling)"]
        PS["plugin-system<br/>Plugin Contracts & Registry"]
        Widgets["widgets Musical UI Blocks<br/>(Staff / Scrollable Piano / Scrollable Fretboard / Controls)"]
        Audio["audio-engine Audio & Clock<br/>(Multi-Samples / Guitar FX / Metronome)"]
        Input["input-service Input Bus<br/>(Web MIDI / Keyboard Map)"]
        Stats["stats-adaptive Stats & Adaptive<br/>(Storage Adapter / Error Weighting)"]
        Theory["music-theory Theory Kernel<br/>(Spelled Pitch / Intervals / Chords / Keys)"]
    end

    Electron["Electron Main Process & Preload Bridge<br/>(Window Lifecycle / Silent MIDI Permissions / Local File Storage)"]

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

### 5.2 Source Directory Structure

```text
MusicTrainer/
├── electron/                     # Electron main process & preload bridge (zero business/theory logic)
│   ├── main.ts                   # Window lifecycle, silent MIDI/media auth, IPC storage & soundpack scan
│   └── preload.ts                # Safe minimal window.electronAPI exposed via contextBridge
├── src/
│   ├── core/                     # [Core Layer]
│   │   ├── music-theory/         # Pure TS theory kernel (zero React/DOM/Audio dependencies)
│   │   ├── audio-engine/         # Web Audio multi-sampler, guitar amp/IR chain & lookahead metronome
│   │   ├── input-service/        # Web MIDI hot-plug listener & dual-layer keyboard map
│   │   ├── stats-adaptive/       # IStorageAdapter + adapters + adaptive item selector
│   │   ├── widgets/              # Layout-decoupled React musical UI widgets
│   │   └── plugin-system/        # MusicPluginDefinition / PluginContext contracts & registry
│   ├── shell/                    # [Host Shell]
│   │   ├── TopBar.tsx            # Single-row compact top bar
│   │   └── StageHost.tsx         # 100% open stage container injecting PluginContext
│   └── plugins/                  # [Independent Plugins]
│       └── ear-trainer/          # Flagship comprehensive ear-training plugin
├── public/
│   └── samples/                  # Bundled real piano & electric guitar samples + Cab IR WAVs
└── docs/
    └── superpowers/specs/        # Architecture & design specifications
```

### 5.3 Three Non-Negotiable Decoupling Red Lines
1. **Red Line 1 (Pure Controlled Widgets)**: Files under `src/core/widgets/*` must never import `audio-engine`, `input-service`, `stats-adaptive`, `shell`, or `plugins`.
2. **Red Line 2 (Plugin Isolation)**: `src/plugins/<A>/*` must never import from `src/plugins/<B>/*`; all core capabilities arrive via `PluginContext`.
3. **Red Line 3 (Platform Abstraction)**: Core modules and plugins must never directly access `window.electronAPI` or Node `fs`; all persistence flows through `IStorageAdapter`.

---

## 6. Core Module Specifications

### 6.1 Music Theory Kernel (`core/music-theory`)
* **Spelled Note vs. Physical MIDI Separation**: `SpelledNote` carries both orthographic spelling (`step`, `alter`, `octave`) and physical pitch (`midi`), distinguishing enharmonic equivalents like `F#4` vs. `Gb4`.
* **Core Capabilities**: `transposeByInterval`, `buildChord` (including `power5` and inversions), `getScaleNotes` across 15 major/minor keys, `getRequiredAccidentalForKey` (explicit natural signs when canceling key signatures), `getSolfegeLabel`, and `buildCadenceProgression` (`I-IV-V-I`).

### 6.2 Audio & Timing Engine (`core/audio-engine`)
* **Multi-Sampling & De-Click Envelope**: Samples spaced every 2–3 semitones are pitch-interpolated via `playbackRate = 2 ** ((targetMidi - sampleMidi) / 12)`. Stopping voices applies an ~80ms exponential fadeout, and `stopAll()` increments `playbackGeneration` to cancel pending arpeggio timers cleanly.
* **Four Built-In Tones & Guitar Amp Chain**:

```mermaid
flowchart LR
    Src["Real Electric Guitar Multi-Sample Voices<br/>(Polyphonic Voices with Smooth Release)"] --> Sum["Guitar Pre-Amp Sum Bus<br/>(Sum Before Non-Linear Clipping)"]
    Sum -->|Clean| CleanEQ["Warm Clean Cabinet Filter"] --> Master["Loudness-Matched Master Output"]
    Sum -->|Overdrive| ODPre["Tight Pre-Highpass"] --> ODShape["4x Oversampled Soft Clipper"] --> ODIR["Real Cabinet IR Convolution"] --> Master
    Sum -->|Distortion| DistPre["Tight Lead Pre-Filter"] --> DistShape["4x Oversampled High-Gain Clipper"] --> DistIR["4x12 Cabinet IR Convolution"] --> Master
```

* **Custom Soundpacks & Metronome**: Auto-scans `%APPDATA%/MusicTrainer/soundpacks/` for user `manifest.json` packs; provides a Web Audio `currentTime` lookahead metronome (`30–240 BPM`) with accent differentiation and visual tick subscriptions.

### 6.3 Multi-Channel Input Service (`core/input-service`)
* **Web MIDI Pass-Through**: Automatically authorizes `midi` and `midiSysex`, handles device hot-plugging, and normalizes `0x90` zero-velocity messages into `noteOff`.
* **Keyboard Bus**: Supports training shortcuts (`Space`, `R`, `Enter`, `1–9`), optional virtual piano keys (ignoring `event.repeat`), and yields silently when focus is inside text inputs.

### 6.4 Layout-Decoupled UI Widgets (`core/widgets`)
1. **`StaffWidget`**: Adaptive SVG engraving via `VexFlow` (`treble`, `treble_8vb`, `bass`, `grand`), semantic note coloring, and optional interactive staff clicking.
2. **`PianoRollWindow`**: 88-key smooth horizontal scrolling viewport with edge fade masks that automatically retract at either end (`A0` or `C8`), key press animations, and `note-name` / `solfege` / `hidden` labels.
3. **`GuitarFretboardWindow`**: Top-to-bottom strings 1–6, parameterized tuning (default standard `E2–E4`), frets `0–22` with clickable **open-string fret 0**, toggleable fret numbers, edge fade masks, and whole-fretboard enharmonic highlighting.
4. **`OptionGrid` & Compact Toolbar Controls**: Responsive answer grids plus hierarchical `SegmentedPills` (`primary` / `subtle`), space-saving `CompactSelect` dropdowns, and single-button `ToggleChip` switches.

### 6.5 Persistence & Adaptive Selector (`core/stats-adaptive`)
* `IStorageAdapter` decouples local storage. `AdaptiveSelector` gives cold-start exploration bonuses for items with `< 3` attempts, boosts weights for recent mistakes and consecutive errors, avoids back-to-back repeats when pool size `> 1`, and safely passes through when pool size `=== 1`.

### 6.6 Plugin Host & Streaming Controls (`core/plugin-system` & `shell`)
* Single-row compact top bar manages only global controls (plugin switcher, instant tone selector, metronome, virtual keyboard toggle, MIDI badge, streak/accuracy).
* Settings separate `immediate` view controls from `next-question` generation rules with automatic persistence and zero confirmation popups.

---

## 7. V1 Flagship Plugin: `ear-trainer`

### 7.1 Structured Two-Row Persistent Toolbar
* **Row 1 (Question Generation — takes effect on next question)**:
  * Left: `Mode` (`Single` / `Interval` / `Chord`), `Difficulty` (`Beginner` / `Intermediate` / `All` / `Custom`), `Key` dropdown, `Range` dropdown, `Reference` dropdown (`I-IV-V-I Cadence` / `Tonic` / `A4` / **`Off`**);
  * Right toggle chips: `Adaptive`, `Descending` (interval mode), `Inversions` (chord mode).
* **Row 2 (Interaction & View — takes effect immediately)**:
  * Left: `Answer View` (`Buttons` / `Piano Roll (+MIDI)` / `Fretboard`), `Playback` (`Arp+Block` / `Arpeggio` / `Block`), `Labels` dropdown;
  * Right toggle chips: `Hint Root`, `Staff Sync`, `Fret Numbers`, `Auto Next`.

### 7.2 Grading & Free-Play A/B Comparison
* **Root Hinting**: Enabled by default on instrument views for intervals/chords, highlighting the root in blue and smartly absorbing duplicate root notes if the user plays a full chord together via MIDI.
* **Post-Answer Free Play**: Wrong answers (or manual advance mode) pause in feedback mode with `[Play Mine]` / `[Play Correct]` A/B buttons and unrestricted audio playback on piano, MIDI, and fretboard without re-scoring.

---

## 8. Decision Ownership

### 8.1 User-Confirmed Decisions
1. "Everything is a plugin" micro-kernel architecture with zero sibling coupling and layout-agnostic widgets.
2. Option 1 stack (TypeScript + React + Vite + Electron).
3. Focus on piano and electric guitar (`Clean` / `Overdrive` / `Distortion`) using real multi-samples and Cab IRs.
4. Core widget suite (staff, scrollable faded piano roll, scrollable faded fretboard with fret numbers, option grids, compact controls), MIDI input, metronome, and adaptive selection.
5. Uninterrupted two-row streaming toolbar with `"Off"` wording for disabled reference audio, instant tone switching, and next-question parameter rollout.

### 8.2 Architect-Supplied Engineering Details
1. Guitar fretboard uses strings 1–6 top-to-bottom with an explicit clickable fret 0 open-string column.
2. Edge fade masks retract automatically when scrolled to either end of the piano roll or fretboard.
3. Chord pool includes electric-guitar `power5` chords, with per-tone loudness matching across all four instruments.
4. Staff clef automatically adapts (`grand` for piano, `treble_8vb` for electric guitar) with a manual override selector.
5. Instrument chord answering defaults to root hinting with concurrent MIDI root absorption and 0.8s auto-advance on correct answers.
