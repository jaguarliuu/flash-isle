---
name: unity-input-system
description: 游戏项目中用于配置 Unity Input System、鼠标锁定和浏览器焦点切换。检查 Esc 解锁、切屏后卡键与恢复点击误开火时使用。
---

# 网页键鼠输入

## 识别输入来源

检查目标工程 manifest、activeInputHandler、现有动作资产、UI 输入模块及网页事件转发。0 为旧输入，1 为新输入，2 为并用。网页层收到输入不代表 Unity 动作已绑定。若需切换后端，先列出旧 API 调用及重启影响。避免网页和 Unity 重复消费同一点击。

## 状态切换

1. 分离菜单和游戏动作，复用已有 Move、Look、Fire 或 Attack、ADS、Reload。区分鼠标相对位移与摇杆速率，避免给每帧累计的鼠标位移再乘帧间隔。
2. 首次点击或恢复时请求锁定，等实际锁定成功并释放该次按键后再接受射击。锁定失败保留可重试入口。清除首次异常位移。
3. Esc、失焦、标签隐藏或失锁时释放持续动作，清空连射和瞄准请求，避免重复订阅。重新聚焦不能直接恢复开火。
4. 在真实网页测试按住移动与开火切屏、菜单点击、重新锁定和重复暂停。记录焦点、锁定、动作映射和发射次数。需要改键时读[绑定参考](references/rebinding.md)。

[上游指南](UPSTREAM.md)提供通用示例，按需查阅。闪游岛改写了技能入口和界面说明，基于 [2edd54a2](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/2edd54a2af7234030770e862b155057df79988be)，保留 LICENSE 和 NOTICE。
