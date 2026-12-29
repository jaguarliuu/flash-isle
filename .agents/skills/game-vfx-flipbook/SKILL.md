---
name: game-vfx-flipbook
description: "Three.js 游戏特效、爆炸、技能命中、刀光、烟尘、粒子及序列帧图集处理。Use for WebGL or WebGPU game VFX and flipbook atlases."
---

# 游戏特效

先查项目 Three.js 版本、渲染器和资源路径。WebGLRenderer 用 scripts/vfx-webgl.js，WebGPURenderer 用 scripts/vfx.js（需 three/webgpu 和 three/tsl）。只取匹配的模块，保留原渲染器。无 Three.js 时只复用原理。
见 [特效制作与验收](workflow.md) 的 Families 按需选择专题。用已有或经授权的 PNG，需原创时用当前可用的图像生成工具。图集处理使用 Node.js 20+，无额外 npm 依赖。在项目目录将 $S 设为本技能绝对路径，单输入仅检测，指定新输出路径才写入。
```powershell
node "$S/scripts/atlas.mjs" "work/raw.png" --grid 4
```
按实际帧数设网格。验证透明边缘、帧间跳变、合成曝光、同时播放时的帧率及资源释放。

来源：[闪游岛 · game-vfx-flipbook](https://meshy.land/zh/skills/game-vfx-flipbook)，闪游岛 Codex 适配版。
