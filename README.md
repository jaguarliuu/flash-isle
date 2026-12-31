# 闪游岛

[进入游戏大厅](https://jaguarliuu.github.io/flash-isle/) · [查看发布进度](https://github.com/jaguarliuu/flash-isle/actions/workflows/pages.yml)

**换电脑继续开发**　看[跨电脑开发与同步](DEVELOPMENT.md)。用 Codex 打开克隆后的仓库根目录，输入 `$flash-isle-dev` 即可调用[项目技能](.agents/skills/flash-isle-dev/SKILL.md)。推送开发分支可换机接力，合入 `main` 会自动发布。

首推 [《七号仓库》V3.1](https://jaguarliuu.github.io/flash-isle/#play/warehouse-07)。在封锁的港区夺回机密数据，或者先去训练场练习射击和翻越。向下滚动可找到休闲小游戏。收藏、最近记录和本地成绩保存在当前浏览器。

首页的四段实机视频静音轮播，可以点击卡片、用方向键或左右滑动来切换。开启系统的减少动态效果设置时，首页默认显示静态画面。点击“立即开玩”后才下载约 47 MB 的 Unity 游戏文件。建议使用支持 WebGL 2 的浏览器。

## [PC 游戏合集](https://jaguarliuu.github.io/flash-isle/#pc)

大厅搜索 `PC` 也能找到这组游戏。鼠标悬停可看实机，点封面进入。按 `/` 打开键位面板，面板内按 `B` 返回大厅。多数游戏按 `F` 切换全屏。单独打开游戏时不显示返回按钮。游戏成绩、城市进度和收藏保存在当前浏览器，离线文件的存档不会自动同步到网站。

- [星律钢琴](https://jaguarliuu.github.io/flash-isle/#play/pianova) · 64 首钢琴曲。用 `D F J K` 跟着落下的音符弹奏，长音按住到末端。也可以选择八键、十键或自由演奏。
- [雪线狙击](https://jaguarliuu.github.io/flash-isle/#play/frostline) · 右键开镜，左键射击，按住 Shift 屏息，空格隐蔽。战斗中按 `F` 侦察，菜单或暂停时按 `F` 切换全屏。
- [钢铁苍穹](https://jaguarliuu.github.io/flash-isle/#play/iron) · [15 秒追击](https://jaguarliuu.github.io/flash-isle/#play/chase) · [午夜封锁](https://jaguarliuu.github.io/flash-isle/#play/lockdown) · [飞越翠谷](https://jaguarliuu.github.io/flash-isle/#play/valley)
- [星糖捏捏](https://jaguarliuu.github.io/flash-isle/#play/sugarpop) · [潮汐货港](https://jaguarliuu.github.io/flash-isle/#play/tideport) · [城在指间](https://jaguarliuu.github.io/flash-isle/#play/city) · [探索版](https://jaguarliuu.github.io/flash-isle/#play/explore) · [城市 2048](https://jaguarliuu.github.io/flash-isle/#play/mini) · [雪人小镇](https://jaguarliuu.github.io/flash-isle/#play/snow) · [三羊开泰](https://jaguarliuu.github.io/flash-isle/#play/fortune)
- [提肛节奏大师](https://jaguarliuu.github.io/flash-isle/#play/beat) · [舒缓版](https://jaguarliuu.github.io/flash-isle/#play/slow) · [霓虹疾驰](https://jaguarliuu.github.io/flash-isle/#play/neon) · [云端邮差](https://jaguarliuu.github.io/flash-isle/#play/sky) · [星轨突袭](https://jaguarliuu.github.io/flash-isle/#play/orbit) · [遗迹回路](https://jaguarliuu.github.io/flash-isle/#play/relic) · [光环一拍](https://jaguarliuu.github.io/flash-isle/#play/game-5ac57c2c2ac8)

## 游戏开发技能库

[浏览技能、复制安装指令或下载 ZIP](https://jaguarliuu.github.io/flash-isle/skills.html) · [查看技能文件](.agents/skills/)

仓库内置 13 个游戏开发技能，另外还有本项目专用的 `$flash-isle-dev`。克隆后用 Codex 打开仓库根目录，输入 `$` 选择技能即可。想在别的项目中使用时，把所选技能解压到该项目的 `.agents/skills/`。保留原文件夹结构，先查阅来源说明和脚本，避免覆盖已有的同名技能。

- 美术、特效和声音可从 `$meshy-land-art`、`$game-vfx-flipbook`、`$stylized-foliage`、`$game-audio` 开始。V3 附 6 张对照图和材质检查器。音效轻量版包含 512 个源索引标注为 CC0 的短音效，详见[音效说明](.agents/skills/game-audio/SKILL.md)。
- 射击和动作包括 `$fps-shooter`、`$game-feel`、`$unity-animation`、`$voxel-destruction-budget`。Unity 工程另有输入、物理、配置管理、Web 构建与体积优化五项。
- 四项 Meshy 适配技能保留 MIT 许可和来源，八项 [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/2edd54a2af7234030770e862b155057df79988be) 适配技能保留 Apache 2.0 许可和 NOTICE。V3 样板的使用范围见[说明](.agents/skills/meshy-land-art/NOTICE)。各技能按各自许可使用。

维护技能时，修改仓库内的 `.agents/skills/<名称>/`。新增文件还需更新 [发布文件清单](skill-files.json)，新增技能还需补充 [目录资料](skills.mjs) 和 `.gitignore`。构建会为单项和整包生成有版本区分的 ZIP 与 SHA-256 校验值。下载包按技能目录组织，网站不会在访问首页时下载这些包。

## 七号仓库

[warehouse](warehouse/) 存放网页版运行文件、预告片和首页镜头。发布时会校验游戏分块解压后的长度和 SHA-256。网址中的游戏编号保持不变，版本更新时资源路径自动更换。

枪械与动画使用 [r4m 的 HK 416 A7](https://sketchfab.com/3d-models/hk-416-a7-free-download-a16768f0ffa24737a4fe324a411cfbd9) 和 [BURNER 的 HK416 A7 FPS ANIMATION](https://sketchfab.com/3d-models/hk-416-a7-fps-animation-9c05037d7d114ff28a82d8a83003b2bd)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名。游戏调整了材质、镜头、动画分段、服装和蒙皮。

## 添加休闲小游戏

1. 将经审核、拥有发布权的 UTF-8 单文件 HTML 放入 [games](games/) 顶层。样式、脚本和素材请内嵌。支持中文文件名。
2. 提交到 `main`。也可以在 GitHub 网页的 `games` 目录选择 **Add file → Upload files**，上传后提交。
3. GitHub Actions 会自动测试、生成清单并发布。工作流成功后刷新大厅，或者保持大厅在前台等待下次检查。缓存可能使更新略有延迟。

一个 HTML 就能上架，默认取网页标题，缺少标题时用文件名。使用同名文件可以补充资料，例如 `月球漫步.html`、`月球漫步.webp`、`月球漫步.json` 和 `月球漫步.mp4`。封面推荐 16∶10。可选的 JSON 示例如下。

```json
{
  "title": "月球漫步",
  "genre": "冒险",
  "tags": ["横版", "跳跃"],
  "description": "跨过月坑，抵达补给站。",
  "controls": [["空格", "跳跃"]],
  "featured": false,
  "order": 100
}
```

含有一段较大视频的单文件游戏可在 JSON 中设置 `"streamVideo": true`，示例见[舒缓版](games/slow.json)。将一个完整的 `data:video/mp4;base64,…` 放在单引号或双引号中。构建时会把视频原样提取到游戏入口同一目录，源 HTML 仍可独立播放。建议让 MP4 的索引位于文件开头，并用支持 HTTP Range 的服务测试快进和回退。大厅悬停用的同名 MP4 预览保持独立。

同名更新会保留游戏编号，内容变化会生成新的资源地址。设置 `"hidden": true` 可从新发布的站点中移除游戏。仓库和提交历史仍然公开，禁止提交私密文件、账号凭证、未公开草稿或不受信任的代码。游戏在同一网站下运行，存档请使用独立键名。

## 本地预览

使用 Node.js 24，无须安装 npm 依赖。运行 `node --test test.mjs` 和 `node build.mjs`，再用 `python -m http.server 8000 --bind 127.0.0.1 --directory dist` 启动预览。仅发布自动生成的 `dist` 内容。
