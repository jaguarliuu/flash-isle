---
name: unity-physics
description: 游戏项目中用于排查 Unity 3D 碰撞层、角色阻挡、触发器和射线遮挡。定位玩家穿箱、射线打到自身和掩体漏判时使用。
---

# 物理与碰撞

## 先查场景实际生成结果

检查 Prefab、场景实例及生成器，记录每类物体的 Collider、Layer、Trigger、Rigidbody 或 CharacterController、查询掩码。确认脚本是否在运行时移除碰撞体，相机与玩家是否使用不同掩码。不能从画面或相机行为推断玩家和子弹的碰撞规则。

- 分别列出玩家移动、准星查询、枪口遮挡、可交互触发器和展示相机各自应该命中的对象。核对物理层矩阵与每条射线的掩码和触发器策略，区分刚体接触和主动查询。
- 动态刚体按物理步进处理力和移动，检查高速移动的穿透。角色控制器先检查坡度、台阶和皮肤宽度。静态箱体优先检查简化形状与可见轮廓的误差。
- 在箱侧、斜角、接缝、内部起点和触发区域测试，记录射线起点、方向、长度、首个命中对象及层。先复现再改，避免为单个误判关闭全局碰撞。

查阅[射线与关节](references/raycasting-and-joints.md)。仅二维任务查[2D 物理](references/physics-2d.md)。

[上游指南](UPSTREAM.md)提供通用示例，按需查阅。闪游岛改写了技能入口和界面说明，基于 [2edd54a2](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/2edd54a2af7234030770e862b155057df79988be)，保留 LICENSE 和 NOTICE。
