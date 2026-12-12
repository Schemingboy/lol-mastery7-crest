![七级狗牌运行效果](reference/运行截图.png)

# 七级狗牌与「?」信号

老版 7 级成就表情与「?」敌人消失信号的独立 WebGL 播放器与可复用 Three.js 特效模块。

## 快速开始

- **直接使用**：双击根目录 [`打开看狗牌.html`](./打开看狗牌.html)，离线可用，无需本地服务器或联网。
- **URL 参数**：支持 `?t=2.4`（静止到指定秒数）与 `?mode=ping&t=0.5`（切换为「?」信号）。
- **交互控制**：点击画面、点「重播」或按 `Space` 带声重播；下拉框或按 `?` 切换特效；拖动进度条逐帧预览；支持 `0.25×` / `0.5×` / `1×` 变速与系统「减少动态效果」设置。

## 本地开发与构建

```powershell
# 启动本地开发服务器，浏览器访问 http://127.0.0.1:8000/demo/index.html
python -m http.server 8000 --bind 127.0.0.1

# 修改 demo/ 或 assets/ 后重建单文件 HTML（仅依赖 Python 标准库）
python tools/build_single.py
```

## 嵌入或复用

### 方式一：iframe 嵌入播放器

```html
<iframe src="./demo/index.html"
        title="七级狗牌与问号信号"
        style="width:100%;height:750px;border:0"
        allow="autoplay"></iframe>
```

### 方式二：接入已有 Three.js 场景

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
│   ├── player/            # 播放器层：舞台（stage）、时钟（clock）、音频（audio）、控件（controls）
│   ├── vfx/               # 特效内核：粒子引擎（particle-engine）、狗牌（crest）、信号（ping）
│   └── vendor/ & utils/   # 离线 Three.js 运行时
├── data/                  # 原始解包数据与时间轴表（非运行时依赖）
│   ├── crest/             # 狗牌时间轴、骨骼动画帧、原始模型/音频/贴图
│   └── ping/              # 「?」信号时间轴、原始音频/贴图
├── reference/             # 运行截图与对照视频
└── tools/                 # 构建脚本（build_single.py）与格式解析脚本（extract/）
```

## 开源许可

内置 Three.js 遵循 MIT 协议，见 [`demo/vendor/THREE-LICENSE.txt`](demo/vendor/THREE-LICENSE.txt)。
