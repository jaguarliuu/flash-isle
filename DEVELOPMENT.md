# 闪游岛 · 换电脑继续开发

**交接时记住分支名和最后一次提交号。** 电脑 A 提交并推送，电脑 B 拉取同一个分支。只有 `main` 的更新会触发本站自动部署。GitHub 远端是两台电脑共享进度的地方。

| 想做什么 | 应该怎么做 |
| --- | --- |
| 第一次换电脑 | 克隆仓库，用 Codex 打开有 `build.mjs` 的目录 |
| 同步半成品，线上保持原样 | 推送到 `game/游戏短名` 分支，另一台电脑切到它 |
| 上架或更新游戏 | 测试通过后，合并到 `main` 并检查 Pages 部署 |
| 暂时保密 | 留在本机或使用专门的私有仓库。这里的所有远端分支和提交历史都公开 |

仓库包含网站、单文件游戏、构建工具、[Codex 技能](.agents/skills/flash-isle-dev/SKILL.md)和《七号仓库》网页版运行包。Unity 工程、Blender 源文件、Codex 聊天、其他本机技能和浏览器存档不会随这次克隆同步。开发单 HTML 游戏无需安装 Unity、Blender，也无需腾讯云密钥。

新电脑会一起获得 [13 个游戏开发技能](.agents/skills/) 和单独的项目技能。用 Codex 打开仓库后即可按需调用。输入 `$game-audio 为捡金币找三个音效候选` 可试用轻量音效库。后续在仓库目录里更新技能并推送，其他电脑拉取对应分支就能同步。机器上单独安装的同名副本需自行管理。若列表有重名，请按路径选仓库内的版本。其他项目可以从[技能库](https://jaguarliuu.github.io/flash-isle/skills.html)按需安装。

## 1. 新电脑只做一次

安装 [Git](https://git-scm.com/downloads)、[Node.js 24](https://nodejs.org/dist/latest-v24.x/) 和浏览器。下面用 [Python 3](https://www.python.org/downloads/) 做预览，也可用已有的本地静态服务器。无需 `npm install`。想让 Codex 帮忙就同时安装并登录 Codex。

在准备放项目的父目录打开终端。以下命令以 Windows PowerShell 为例，macOS / Linux 通常把 `python` 换成 `python3`，Windows 也可用 `py -3`。

```powershell
git --version
node --version
python --version
git clone https://github.com/jaguarliuu/flash-isle.git
cd flash-isle
git status -sb
```

已有克隆时直接进入原目录，不必再克隆。下载 ZIP 缺少 Git 历史，无法直接拉取和推送。读取公开仓库不需要写权限。推送时请登录有仓库写权限的 GitHub 账号，HTTPS 可使用 [Git 凭据管理器](https://docs.github.com/zh/get-started/git-basics/caching-your-github-credentials-in-git)的浏览器登录。不要把令牌写进命令、聊天或文件。

首次提交前用 `git config user.name` 和 `git config user.email` 查看提交署名。缺失时把以下示例换成自己的信息。希望隐藏私人邮箱时，可复制 [GitHub 邮箱设置](https://github.com/settings/emails)中提供的 noreply 地址。

```powershell
git config --local user.name "你的公开署名"
git config --local user.email "你的 GitHub noreply 邮箱"
```

## 2. 直接让 Codex 接手

用 Codex 打开刚克隆的 `flash-isle` 目录。项目技能随仓库一起更新，无需复制用户目录。输入 `$flash-isle-dev`，选择一条符合当前目标的提示。

> $flash-isle-dev 这是新电脑。先核对环境和本地、远端分支，找到上次推送的进度，启动本地预览。不要发布。

> $flash-isle-dev 从最新 main 新开 game/moon-hop 分支，开发单 HTML 游戏《月球漫步》，支持鼠标、空格和触屏。先在本机试玩，不推送。

> $flash-isle-dev 把《月球漫步》的当前进度提交并推送到 game/moon-hop，在提交说明里写明下一步，给我另一台电脑的接续命令。不要合入 main。

> $flash-isle-dev 接续 game/moon-hop，读取最后的提交说明，先同步、构建并打开这款游戏，暂不发布。

若技能未出现，核对打开的目录是否包含 `.agents/skills/flash-isle-dev/SKILL.md`，然后重启 Codex。也可直接要求它读取该文件并按指引操作。参见 [Codex 项目技能说明](https://developers.openai.com/codex/skills/)。

## 3. 两台电脑手动接力

以下用尚未创建的 `game/moon-hop` 举例。实际使用时换成自己的分支名和文件名。**每次换机先运行 `git status -sb`**。若有本地改动或命令报错，先核对差异和分支，不要继续整段执行。

### 电脑 A 开始新游戏

```powershell
git switch main
git pull --ff-only origin main
git switch -c game/moon-hop
```

在 `games/moon-hop.html` 编写 UTF-8 游戏，内嵌样式、脚本和运行素材。用 `<title>月球漫步</title>` 设置名称。可选 `games/moon-hop.json`、`games/moon-hop.webp` 和 `games/moon-hop.mp4`，格式见 [README](README.md)。可参考[光环一拍](games/光环一拍.html)。更新老游戏时保留文件名和已有 ID，避免收藏和直达链接失效。

### 在本地试玩

在仓库根目录依次执行，测试和构建都通过后再启动预览。

```powershell
node --test test.mjs
node build.mjs
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开[本地大厅](http://127.0.0.1:8000/)，或[直达示例游戏](http://127.0.0.1:8000/#play/moon-hop)。示例链接在创建并构建后才有效。实际 ID 可从 `dist/library/catalog.json` 查到。新游戏自动进入休闲区，首页主推仍为《七号仓库》。

- 实际开始一局，检查操作、结束、重开和返回大厅，按需测试手机窄屏及触控。自动测试只覆盖上架规则。
- 修改后在另一个终端进入同一仓库，重新执行 `node build.mjs` 并刷新浏览器。`dist/` 会重建，始终修改源文件。用 Ctrl+C 停止预览服务。

### 电脑 A 收工并同步

在自己的开发分支执行。第一条命令确认当前分支为 `game/moon-hop`。如果还制作了封面或资料，使用 `git add -- games/moon-hop.json games/moon-hop.webp` 等命令分别加入实际存在的文件。

```powershell
git status -sb
git add -- games/moon-hop.html
git diff --cached --name-status
git diff --cached --check
git commit -m "月球漫步：完成跳跃和计分" -m "已测键盘和重开。下一步调触屏操作。"
git push -u origin game/moon-hop
git status -sb
git log -1 --oneline
```

先核对暂存清单，只提交本次工作，并按实情填写提交说明。只有推送成功的提交才会在另一台电脑出现。记下分支和提交号。`git stash`、未提交文件和本地 commit 都不会自动上传。

### 电脑 B 第一次接手这个分支

```powershell
git status -sb
git fetch origin
git branch -a -vv
git switch --track origin/game/moon-hop
git log -1 --format=full
```

核对提交号和待办，再按上面的步骤构建预览。若本地已经有同名分支，就按下一段操作，不再执行 `--track`。

### 今后两台电脑轮流接手

```powershell
git status -sb
git switch game/moon-hop
git pull --ff-only origin game/moon-hop
git log -1 --format=full
```

修改后重复“收工并同步”。建议先在一台电脑推送成功，再到另一台电脑继续。同一个单文件游戏在两台机器上同时改动时，合并更容易冲突。

## 4. 准备公开上架时

1. 确认开发分支已经推送，打开 [GitHub 分支比较页](https://github.com/jaguarliuu/flash-isle/compare)，选择 `base: main` 和自己的开发分支。检查变更范围，创建 Pull Request。
2. 确认合并内容与本地试玩结果一致，再合并到 `main`。如果 `main` 已有别的改动，先合并最新变更到开发分支，解决冲突并重新测试。
3. 到 [Actions](https://github.com/jaguarliuu/flash-isle/actions/workflows/pages.yml) 检查对应提交的构建和部署，再到[线上大厅](https://jaguarliuu.github.io/flash-isle/)实际打开游戏。仅推送开发分支不会生成独立试玩网址。
4. 两台电脑下次开始新任务时都用 `git switch main` 和 `git pull --ff-only origin main` 更新本地。新任务再开新分支。

## 5. 遇到问题时

| 现象 | 处理 |
| --- | --- |
| 换机后找不到进度 | 两边核对 `git branch -vv` 和 `git log -1 --oneline`。在原电脑确认文件已跟踪且推送成功，在新电脑执行 `git fetch origin` 后查看 `git branch -r`。 |
| 新文件没同步或没上架 | 用 `git check-ignore -v -- 文件路径` 检查忽略规则。HTML 放在 `games/` 顶层，扩展名用小写，检查同名资料中的 `hidden`。重新构建并查看清单。 |
| 推送被拒绝，或提示无法快进 | 保留本地进度。运行 `git fetch origin` 和 `git log --oneline --left-right HEAD...origin/game/moon-hop` 比较两侧。可让 Codex 协助逐处合并，重新测试后再推送。不要强推或硬重置。 |
| Git 提示 403 | 检查登录账号和仓库写权限。`user.name` 与 `user.email` 只改变提交署名。 |
| 换机后没有之前的存档 | 游戏进度、收藏和最近玩过保存在原浏览器中，Git 只同步受版本管理的项目文件。 |
