![七级狗牌运行效果](reference/运行截图.png)

# 七级狗牌与「?」信号 / Old Mastery 7 & "?" Missing Ping (1080p True Alpha)

> **English Quick Start** — Offline WebGL player & reusable Three.js VFX module for the classic **Mastery 7 Emote** + **"?" Enemy Missing Ping**, rendered with **true RGBA transparency** (no chroma-key green spill) and original SFX.
> - **For Video Editors (CapCut / Premiere / AE / DaVinci — zero setup)**: Go to [**Releases → v1.0.0**](https://github.com/Schemingboy/lol-mastery7-crest/releases/tag/v1.0.0), download the single 4 MB file `lol-mastery7-crest-player.html`, double-click it offline in any browser, and click **「导出透明素材」 (Export Transparent Pack)** to download a `.zip` with a `1080×1080` 30 fps RGBA PNG sequence (`frames/`) + original audio (`audio/`).
> - **For OBS Live Overlay**: Add a Browser Source pointing to `lol-mastery7-crest-player.html?clean=1` (or `?mode=ping&clean=1` for the "?" ping) for a clean transparent overlay with all UI hidden.
> - **URL Params**: `?mode=ping`, `?t=2.4`, `?bg=transparent|dark|black|magenta`, `?clean=1`.

---

老版 7 级成就表情与「?」敌人消失信号的独立 WebGL 播放器与可复用 Three.js 特效模块，默认输出透明通道，方便直接用于视频剪辑与直播叠加。

## 快速开始

- **直接使用**：双击根目录 [`打开看狗牌.html`](./打开看狗牌.html)，离线可用，无需本地服务器或联网。
- **交互控制**：点击画面、点「重播」或按 `Space` 带声重播；下拉框或按 `?` 切换特效；拖动进度条逐帧预览；支持 `0.25×` / `0.5×` / `1×` 变速、背景切换与系统「减少动态效果」设置。
- **URL 参数**：`?mode=ping`（切换为「?」信号）、`?t=2.4`（停在指定秒数）、`?bg=transparent|dark|black|magenta`（背景模式，默认 `transparent`）、`?clean=1`（纯净透明模式，隐藏全部 UI 与棋盘格）。

## 用于视频剪辑与直播

### 方式一：一键导出透明素材（推荐）

打开 [`打开看狗牌.html`](./打开看狗牌.html)，选好「狗牌」或「? 信号」，点击底部 **「导出透明素材」**，即可下载包含 `1080×1080` 透明通道 PNG 序列（30 fps）与对应音效的 `.zip` 包（无需安装 Python 或 FFmpeg）：

- **剪映 / Premiere / After Effects / DaVinci Resolve**：解压后将 `frames/` 按 **30 fps 图像序列**导入时间线，再将 `audio/` 中的音频与第 0 帧对齐，即可无损透明叠加、无需抠像。
- **如需封装为单个透明视频（可选，需 FFmpeg）**：

```powershell
# 透明 MOV（ProRes 4444，剪映 / PR / AE / Final Cut / DaVinci 通用）
ffmpeg -framerate 30 -i frames/mastery7-crest_%04d.png -i audio/crest7.ogg -c:v prores_ks -profile:v 4444 -pix_fmt yuva444p10le -c:a pcm_s16le mastery7-crest.mov

# 透明 WebM（VP9 + Alpha，OBS / Web / DaVinci 适用，体积小）
ffmpeg -framerate 30 -i frames/mastery7-crest_%04d.png -i audio/crest7.ogg -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 4M -c:a libopus mastery7-crest.webm
```

### 方式二：OBS 浏览器源直接透明叠加

在 OBS 添加「浏览器」源，指向本地 `打开看狗牌.html?clean=1`（问号信号为 `打开看狗牌.html?mode=ping&clean=1`），页面自动以纯透明背景运行且不显示任何按钮。

## 本地开发与构建

```powershell
# 启动本地开发服务器，浏览器访问 http://127.0.0.1:8000/demo/index.html
python -m http.server 8000 --bind 127.0.0.1

# 修改 demo/ 或 assets/ 后重建单文件 HTML（仅依赖 Python 标准库）
python tools/build_single.py
```

## 嵌入或复用

### iframe 嵌入

```html
<iframe src="./demo/index.html?clean=1"
        title="七级狗牌与问号信号"
        style="width:100%;height:750px;border:0;background:transparent"
        allow="autoplay"></iframe>
```

### 接入已有 Three.js 场景

`demo/vfx/` 不依赖 DOM 与播放器状态，可直接导入；传入自定义 `resolveUrl` 即可脱离 `demo/assets.js`：

```js
import { createCrestEmote, createMiaPing } from './demo/vfx/index.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const crest = createCrestEmote({
  scene,
  camera,
  reduced,
  resolveUrl: (name) => `/assets/crest/${name}`,
});

await crest.ready;
// 每帧调用：crest.update(clockSeconds, effectAgeSeconds)
```

## 目录结构

```text
├── 打开看狗牌.html        # 单文件离线播放器（构建产物，请勿手改）
├── assets/                # 运行时最小素材集
│   ├── crest/             # 狗牌模型、贴图与音效
│   └── ping/              # 「?」信号贴图与音效
├── demo/                  # 播放器源码与 VFX 模块
│   ├── index.html         # 页面入口
│   ├── styles.css         # 样式表
│   ├── main.js            # 应用组装入口
│   ├── assets.js          # 运行时资源路径清单
│   ├── player/            # 播放器层：stage / clock / audio / controls / exporter
│   ├── vfx/               # 特效内核：particle-engine / crest / ping
│   └── vendor/ & utils/   # 离线 Three.js 运行时
├── data/                  # 原始解包数据与时间轴表（非运行时依赖）
│   ├── crest/             # 狗牌时间轴、骨骼动画帧、原始模型/音频/贴图
│   └── ping/              # 「?」信号时间轴、原始音频/贴图
├── reference/             # 运行截图与对照视频
└── tools/                 # 构建脚本（build_single.py）与格式解析脚本（extract/）
```

## 开源许可

内置 Three.js 遵循 MIT 协议，见 [`demo/vendor/THREE-LICENSE.txt`](demo/vendor/THREE-LICENSE.txt)。
