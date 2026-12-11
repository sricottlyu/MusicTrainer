[简体中文](#简体中文) | [English](#english)

<a id="简体中文"></a>

# 第三方开源音频采样与软件署名声明

MusicTrainer 内置的真实乐器多采样与吉他音箱箱体脉冲响应（Cab IR）文件均来自开放许可的开源音频项目，特此致谢并保留原始许可声明：

## 1. 三角钢琴多采样 (`public/samples/piano/`)
- **音源名称**：Salamander Grand Piano (Yamaha C5)
- **录制/作者**：Alexander Holm
- **分发整理**：`Tonejs/audio` 与 `nbrosowsky/tonejs-instruments`
- **开源协议**：Creative Commons Attribution 3.0 (CC BY 3.0)
- **许可链接**：https://creativecommons.org/licenses/by/3.0/

## 2. 电吉他清音多采样 (`public/samples/electric-clean/`)
- **音源名称**：Karoryfer Samples Clean Electric Guitar
- **录制/作者**：Karoryfer Samples (`karoryfer.com`)
- **分发整理**：Nick Brosowsky (`nbrosowsky/tonejs-instruments`)
- **开源协议**：Creative Commons Attribution 3.0 (CC BY 3.0)（包装脚本为 MIT License）
- **项目链接**：https://github.com/nbrosowsky/tonejs-instruments

## 3. 电吉他音箱箱体脉冲响应 (`public/samples/cab-irs/`)
- **音源名称**：Guitar Speaker Cabinet Impulse Responses (`.wav`)
- **来源项目**：`tone-3000/neural-amp-modeler-wasm` (`ui/public/irs/`, MIT License) 及 `orodamaral/Speaker-Cabinets-IRs`
- **具体文件溯源**：详见 `public/samples/cab-irs/manifest.json`

---

<a id="english"></a>

# Third-Party Open-Source Audio Samples & Attributions

The built-in real instrument multi-samples and guitar cabinet impulse responses (Cab IRs) bundled with MusicTrainer come from openly licensed audio projects. Original attributions and license notices are preserved below:

## 1. Grand Piano Multi-Samples (`public/samples/piano/`)
- **Source**: Salamander Grand Piano (Yamaha C5)
- **Author / Recording**: Alexander Holm
- **Distribution**: `Tonejs/audio` and `nbrosowsky/tonejs-instruments`
- **License**: Creative Commons Attribution 3.0 (CC BY 3.0)
- **License URL**: https://creativecommons.org/licenses/by/3.0/

## 2. Clean Electric Guitar Multi-Samples (`public/samples/electric-clean/`)
- **Source**: Karoryfer Samples Clean Electric Guitar
- **Author / Recording**: Karoryfer Samples (`karoryfer.com`)
- **Distribution**: Nick Brosowsky (`nbrosowsky/tonejs-instruments`)
- **License**: Creative Commons Attribution 3.0 (CC BY 3.0) (wrapper code under MIT License)
- **Repository**: https://github.com/nbrosowsky/tonejs-instruments

## 3. Guitar Cabinet Impulse Responses (`public/samples/cab-irs/`)
- **Source**: Guitar Speaker Cabinet Impulse Responses (`.wav`)
- **Upstream Projects**: `tone-3000/neural-amp-modeler-wasm` (`ui/public/irs/`, MIT License) and `orodamaral/Speaker-Cabinets-IRs`
- **File Provenance**: See `public/samples/cab-irs/manifest.json`
