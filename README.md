# MusicTrainer

面向钢琴与电吉他学习者的**插件化音乐与乐理综合训练桌面端（Windows 10 / 11）**。

遵循“**微内核底座 + 独立练习插件**”架构：底层提供与具体题型彻底解耦的乐理计算内核、真实多采样音频与电吉他箱体脉冲（Cab IR）效果链、高精度双时钟节拍器、Web MIDI / 键盘输入总线、布局无关的音乐 UI 积木库（五线谱、滑动渐变钢琴窗、带 0 品空弦列的滑动渐变吉他指板、选项按钮组）以及弱项自适应统计引擎；上层练习全部以独立插件形式自由拼装。

---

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

---

## 核心架构与目录说明

```text
electron/                  # Electron 主进程与 Preload 安全 IPC 桥（MIDI 静默授权、本地 JSON 存储、自定义音源扫描）
src/
  core/                    # 【底座核心层】同级模块零耦合，严禁反向依赖 shell 或 plugins
    music-theory/          # 音高拼写与物理 MIDI 分离、音程/和弦/强五和弦、15 调号与 I-IV-V-I 终止式
    audio-engine/          # 真实多采样插值、80ms 防爆音包络、电吉他 4x 过采样削波 + Cab IR 卷积、高精度节拍器
    input-service/         # Web MIDI 热插拔直通（含 0x90 零力度松键归一化）与电脑键盘快捷键/虚拟琴键映射
    stats-adaptive/        # IStorageAdapter 存储抽象与冷启动/错题加权弱项自适应抽题器
    widgets/               # 100% 布局解耦的纯受控视觉积木（StaffWidget / PianoRollWindow / GuitarFretboardWindow / OptionGrid）
    plugin-system/         # 插件标准接口契约与注册表
  shell/                   # 【轻量宿主外壳】全局窄顶栏 + 100% 开放主舞台容器
  plugins/
    ear-trainer/           # 【V1 首发实战插件】综合练耳（单音 / 音程 / 和弦，串联全部底座积木）
public/
  samples/                 # 开源真实三角钢琴、电吉他清音多采样与真实吉他音箱 Cab IR 脉冲文件（详见 NOTICE.md）
```

---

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

---

## 如何新增一个练习插件

所有练习插件互不耦合：
1. 在 `src/plugins/` 下新建文件夹（如 `src/plugins/sight-reading/`），导出一个实现 `MusicPluginDefinition` 接口的对象；
2. 在插件组件内按需组合 `src/core/widgets` 中的 `StaffWidget`、`PianoRollWindow`、`GuitarFretboardWindow`、`OptionGrid`，并通过宿主注入的 `context` 使用 `audio`、`input`、`stats` 与 `storage`；
3. 在 `src/App.tsx` 的默认插件列表中加入该插件对象，顶部导航栏即自动出现入口并接管其持久化与统计简报。

---

## 开源许可与音频署名

- 项目源码许可详见 `LICENSE`；
- 内置真实三角钢琴采样、电吉他采样与音箱脉冲响应（Cab IR）的原始作者与开放许可署名详见 `NOTICE.md`。
