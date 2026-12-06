## 这个 skill 做什么

pixelfx 是一个用代码写的像素特效库，有 244 个现成特效（火、爆炸、冰、雷、魔法、天气、UI、拾取物、小怪物等）。每个特效是一个 JS 文件，往“颜色”和“发光”两层缓冲里逐帧画像素，不用任何图片。skill 教 agent 先找现成特效改参数；需要新特效时，按“写草稿、渲染、看图、修正”的循环做到像手绘；最后导出 sprite sheet 给任何引擎用。

## 什么时候用

- 2D 游戏需要像素特效、打击感、拾取闪光、天气或环境循环
- 想把某个特效换色、镜像，导出到 Godot、Unity、Phaser
- 要写一个新的像素特效，并逐帧检查是否无缝、是否干净

## 怎么装

下载本页的 ZIP，把 `pixelfx/` 整个文件夹放进 agent 的 skills 文件夹：Claude Code 用 `.claude/skills/`，Codex、Gemini CLI、OpenCode 用 `.agents/skills/`，Cursor 用 `.cursor/skills/`，Copilot 用 `.github/skills/`，Windsurf 用 `.windsurf/skills/`，然后重启 agent。特效库和工具在 `pixelfx/upstream-support/` 里，不需要再从 GitHub 克隆，装好 Node 18 以上即可。也可以直接对 agent 说：Install the skill from https://gameskill.dev/skills/pixelfx/install.md

## 最小示例

`gameskill/examples/` 是我们自己做的「雨夜灯笼小院」环境循环：一个按 AUTHORING.md 规范新写的特效 `lantern-sway`（挂着的灯笼随风摆动、火苗闪烁、灯光照亮地面），和库里的雨、火盆叠在 320x180 的画面里，渲染成无缝循环；再把火盆导出成 sprite sheet，在 Godot 4.7 里按 JSON 建 SpriteFrames 播放。

## 我们怎么测的

用 Node 22 直接跑 skill 自带的工具：`tools/check.mjs` 检查我们的新特效和用到的库特效，`tools/render.mjs --sheet` 导出 sprite sheet；我们的脚本检查循环首尾帧一致、同一种子渲染两次结果相同；最后用 Godot 4.7.2 无界面模式读 JSON 建 SpriteFrames，确认帧数、尺寸、帧率和循环设置。结果在 `gameskill/test-report.json`。

## 搭配

- `game-feel`：把特效和顿帧、震屏一起调
- `rng-vfx`：高分辨率或 3D 的实时特效
- `godot-animation`：在 Godot 里播放和切换 sprite 动画
