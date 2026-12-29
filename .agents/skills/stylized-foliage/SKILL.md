---
name: stylized-foliage
description: "网页 3D 植被渲染、风吹草地、花海、卡通树木、落叶、实例化和 LOD。Use for stylized foliage in WebGPU, WGSL or Three.js TSL scenes."
---

# 风格化植被

本技能提供算法与着色器片段。按需读取 [植被技术指南](workflow.md) 的草地、花、树或落叶章节。先确认坐标系、地形高度采样、光照、渲染器和目标设备。已有项目保留其架构，独立网页可用本地静态服务预览。
WebGPU 可用时按 WGSL 或 Three.js TSL 实现。仅支持 WebGL 时改用实例化网格、GLSL 与简化风场，不能直接加载 WGSL。移动端先降低草丛密度和阴影开销，再调远近分级。用低视角和俯视检查悬空、闪点和切换突变。区分真机帧率与软件渲染。移植参考实现前按指南 Licences 核对并保留第三方声明。

来源：[闪游岛 · stylized-foliage](https://meshy.land/zh/skills/stylized-foliage)，闪游岛 Codex 适配版。
