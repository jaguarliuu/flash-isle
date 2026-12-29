---
name: game-audio
description: "游戏音效、打击声、脚步、界面反馈、环境音和素材检测。Use for game sound design and local SFX search, not general video editing."
---

# 游戏音效

闪游岛轻量版收录 512 个标注为 CC0 的短音效，覆盖 84 类事件。保留原始来源和搜索工具，未收录音乐、语音及环境长循环。需要完整音效库时，从[原始技能页](https://meshy.land/zh/skills/game-audio)自行取得资源，解压后将 GAME_AUDIO_LIB 指向包含 index.json.gz 和分类 ZIP 的目录。

优先用随包音效库。在项目目录运行命令，技能目录只读。PowerShell 中把 $S 设为本 SKILL.md 所在目录的绝对路径。无需 Meshy 账号。中文查询可补充英文物体、动作和材质关键词。
```powershell
python -X utf8 "$S/scripts/find_sound.py" search "coin pickup" --look cartoon --count 3
python -X utf8 "$S/scripts/find_sound.py" events
```
仅搜索时停在候选列表。批量匹配、提取或检测时查阅 [音效工作流](workflow.md)，其中的 references 和 scripts 路径相对技能目录，输出相对项目。take 会更新清单，只对工作副本操作。环境变量 GAME_AUDIO_LIB 可覆盖默认库，异常时检查它。
缺失音效可按需使用本地预设或 Sound 工具。原创新音乐默认使用 Sound，沿用用户明确指定的创作流程。不要自动发起付费任务。区分索引标签、实测结果和实际试听，保留来源及许可。

来源：[闪游岛 · game-audio](https://meshy.land/zh/skills/game-audio)，闪游岛 Codex 适配版。
