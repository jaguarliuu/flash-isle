---
name: voxel-destruction-budget
description: "体素破坏、可拆建筑、挖掘及不同材料的耐久与裂纹判定。Use for voxel damage budgets and partial destruction, not rigid-body collapse alone."
---

# 体素破坏预算

先确定攻击形状、命中点、材料耐久和本次伤害上限。按稳定优先级消耗预算，距离相同时用固定坐标顺序。分开返回已移除体素、剩余耐久变化、纯视觉裂纹与未消耗预算。只有实际移除的体素计入掉落。支撑连通性和坍塌另算。
验证零预算、部分伤害、恰好击碎、软硬材料交界、边缘空击和连续命中。检查初始预算等于实际消耗加剩余值，限定搜索范围。

## Steps

1. Transform the hit point and attack direction into voxel local space, and define a comparable distance or priority for shapes such as spheres and cuts.
2. Collect candidates within a bounded range and spend the budget against material durability in priority order; the last voxel may keep residual durability.
3. When the range is insufficient, candidates may be expanded by rule, but cap the search work; the visual radius must not stand in for the actual budget.
4. Keep crack and feedback radii independent of the removal result, and output the voxels actually removed and those damaged for later mesh and reward processing.

## Deliverables and acceptance

- Deliver the budget consumption rules and the destruction result data.
- Verify soft and hard materials, edge hits and small budgets; cracks are never miscounted as destroyed voxels.


来源：[闪游岛 · voxel-destruction-budget](https://meshy.land/zh/skills/voxel-destruction-budget)，闪游岛 Codex 适配版。
