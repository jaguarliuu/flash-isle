---
name: unity-build-size
description: 游戏项目中用于分析 Unity Web 首次下载量、构建日志、贴图音频与加载耗时。诊断网页首包过大并评估压缩后的画质与加载成本时使用。
---

# 网页体积优化

## 明确口径

优先读 [Web 平台指南](references/platform-web.md)。记录目标浏览器、缓存状态、网络条件、首个可操作时刻和预算单位。仅在项目沿用 50 MB 目标时按该值比较。区分磁盘文件大小、发布压缩包、日志未压缩 MiB、浏览器网络传输和运行内存。

1. 从 HTTP 地址冷启动，清理该测试站点的缓存影响，检查 Service Worker 和 CDN 命中。统计导航到可操作期间实际请求的传输字节，列出 HTML、加载器、WASM、数据及外部资源。单列延迟加载和再次访问，注明跨越时间边界的请求。
2. 从本次 Editor.log 或指定构建日志定位大项。可选的 scripts/build_report.py 读取日志，scripts/check_unity_build_size.py 扫描工程，两者都不能代替浏览器抓取。先检查输入路径和适用平台，不上传日志。
3. 先去掉误打包的场景与重复资源，再逐类比较纹理、音频、网格、着色器变体及裁剪。按使用距离区分手部、枪身与远景。避免把上游批量降分辨率示例直接应用到全库。
4. 同条件重测冷启动、峰值内存和画面。报告前后传输量、首个可操作时间、受影响资源及回退方法。美术对比采用相同机位、材质特写和换光检查。

按需查[glTF 纹理](references/gltf-textures.md)、[桌面](references/platform-desktop-steam.md)、[Android](references/platform-android.md)、[iOS](references/platform-ios.md)。

[上游指南](UPSTREAM.md)提供通用示例，按需查阅。闪游岛改写了技能入口和界面说明，基于 [2edd54a2](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/2edd54a2af7234030770e862b155057df79988be)，保留 LICENSE 和 NOTICE。
