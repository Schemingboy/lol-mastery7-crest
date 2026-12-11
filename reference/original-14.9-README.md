# 老版 7 级狗牌 + ? 信号：14.9 客户端原始素材（2026-11-27）

来源：Riot 官方 CDN 公开的 14.9 游戏客户端（manifest `ADD5B351614ADF93`，指针来自 GitHub `Morilli/riot-manifests` `LoL/EUW1/windows/lol-game-client/14.9.5802108.txt`），外加 CommunityDragon 14.9 导出。没有使用任何泄露源码。解析脚本全部是自写的，格式参考开源项目 LeagueToolkit、cdtb 和 vgmstream。解析脚本见 `scripts/`；下文为 2026-11-27 原始证据记录，待做项描述的是当时状态。

## 文件

| 文件 | 内容 | 怎么来的 |
|---|---|---|
| `crest7.glb` | 7 级狗牌 3D 模型，带骨骼动画（9 块碎片 + 双翼 + 宝石，9.0 s，30 fps）和原贴图 | 模型来自 cdragon `crest_skin07_01.skn`。骨骼 `.skl` 和动画 `.anm` 是从 `DATA/FINAL/Global.wad.client` 里按需取出的：只下载目录和用到的分块。`scripts/toglb.py` 负责合成，压缩关键帧之间按 Catmull-Rom 插值，重采样到 30 fps |
| `audio/mastery7_Play_sfx_MasteryEmote_Level7_buffactivate.wav` | 狗牌音效，5.87 s，44.1 kHz，单声道 | `Common.wad.client` → `misc_emotes_sfx_audio.wpk` → wem `500605162` → vgmstream 转码 |
| `audio/ping_missing_Play_sfx_hud_Pings_MIA.wav` | ? 信号音效，0.98 s，立体声 | `hud_global_audio.bnk` 内嵌 wem `712639833` |
| `audio/mastery7_skin02_variant.wav` | 皮肤版狗牌音效，用作对照组 | wem `397524233` |
| `data/mastery7-timeline.md` | 狗牌粒子系统 12 个发射器：出生时间、寿命、贴图、颜色和缩放曲线，数值原样照抄 | `game/loadouts/summoneremotes.65559343.bin` 中的 `Loadouts/SummonerEmotes/Particles/Masteries/Crest_Skin07_01` |
| `data/ping-missing-timeline.md` | 场景里 ? 信号的 9 个发射器（普通模式和色盲模式各一套） | `game/shared.cdtb.bin` 中的 `Shared/Particles/SR_Pings_Missing` |
| `data/crest7-anim.json` | 11 根骨骼的原始关键帧，未插值 | `scripts/anm.py` |
| `data/*-raw.txt` | 两段特效定义的完整解码 | `scripts/binread.py` |
| `data/event-map*.json` | 音频事件 → 动作 → 声音 → wem 的完整链路 | `scripts/wwise.py` |
| `sidebyside.mp4` | 左：爱给网录屏。右：用原始数据渲染的结果，只有网格、没有粒子。声道：左为录屏原声，右为原始音效 | three.js r160 无头渲染，时间按音频对齐 |

## 证据

- **音效**：
  - 提取的音效和爱给网视频音轨做归一化互相关，峰值 **0.925**；对照组（皮肤版音效）只有 **0.199**。峰值出现在视频第 1.069 s。
  - 狗牌特效定义本身写着 `soundPersistentDefault: 'Play_sfx_MasteryEmote_Level7_buffactivate'`。
  - 问号信号的两个事件 `Play_sfx_hud_Pings_MIA` 和 `Play_sfx_hud_base_Pings_MIA` 各自独立解析，结果都指向同一个 wem `712639833`。
- **骨骼**：11 个骨骼名的 ELF 哈希与动画文件里的骨骼哈希逐一对上，脚本里用 assert 校验。
- **动作**：并排视频里能看到拼合、展翼、第 3.5 s 收拢、消失，和录屏一致，误差在 0.3 s 以内（录屏本身有音画偏差）。网格在 4 s 时消失，对应定义里 `Temp_MeshAnim` 的粒子寿命 4。

## 关键数值摘录

- 狗牌系统 `Transform` 平移为 y −205。网格发射器位置 (0, 250, 0)，出生旋转 X 25°。
- 狗牌各发射器的出生时间：
  - 0 s：Glow_01、Ring_1、sparkles1
  - 0.21 s：Glow_2
  - 0.3 s：Glow_3
  - 1.2 s：SparklesRight、Ring_2
  - 1.3 s：Sparks_1、Ring_3
  - 1.5 s：Aura（绿烟，Mastery_Glow_09，持续 3.5 s，每颗粒子 1 s）
  - 5.7 s：Glow_end
- 场景 ? 信号：
  - 图标初速 (0, 170, 0)，阻尼 (0, 8, 0)，寿命 2.25 s。
  - 涟漪环 `Ripple_Shadow`/`Ripple_NoShadow` 每秒发 1.3 个，色带为金黄 (0.94, 0.72, 0.08)。
  - Flash 寿命 0.3 s。
- 小地图上的 ? 是另一套 UI 贴图（`ux/minimap/pings/mia_new.png`），不走这个粒子系统。

## 没做 / 待做

- 粒子层（光晕、火花、光环、绿烟）只有数值，还没渲染进对比视频。上博客时按 `mastery7-timeline.md` 用 canvas 或 CSS 复刻。
- 贴图用的是 cdragon 导出的 png；`Mastery_Glow_09` 等光效贴图在上一级的 `downloads/14.9/`。
