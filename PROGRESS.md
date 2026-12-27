# 项目进度 · 水果人格测试

> 跨会话交接文件：每完成一个阶段写入关键结论，新会话先读本文件与 `BRANCHING_WORKFLOW.html` 即可直接续接。

## 新会话快速接手（2026-12-27）

| 项 | 值 |
|---|---|
| 本地工作区 | `/Users/apple/WorkBuddy AI/spaces/2026_12_27_16-27-05` |
| GitHub 仓库 | `https://github.com/littlecheng0824-hash/fruit-personality--test.git`（注意双横线 `--`；**公开**） |
| GitHub 主页 | `https://github.com/littlecheng0824-hash/fruit-personality--test` |
| 账号 / 身份 | `littlecheng0824-hash` / `little.cheng0824@gmail.com`（全局 + 本仓库已配置） |
| 默认分支 / 远程分支 | `master`（默认）+ `develop`；远程 `main` 已删除 |
| 当前工作分支 | `develop`，已追踪 `origin/develop`；工作区干净 |
| 推送凭证 | HTTPS PAT 已存入 macOS 钥匙串（`osxkeychain`），`git push` 免输 |
| 工作流图 | 工作区根目录 `BRANCHING_WORKFLOW.html`（已打开过，可直接查看） |
| 产品与技术栈 | React + TypeScript + Vite；48 题、四维度、16 型水果人格、结果长图 |
| 视觉稿 | 由用户在独立窗口处理，本链路不负责视觉稿，也不等待 |
| 仓库可见性决策 | 先公开；若以后需要私有，用户在会话中提出再切双仓库方案 |

**新窗口第一件事**：确认当前分支为 `develop`（`git status`），然后直接开始 React + TypeScript + Vite 项目搭建与业务开发。

## 版本管理工作流（2026-12-27 定稿）

- 常驻分支只有 `master` + `develop`，**不设 release**；线上紧急修复临时切 `hotfix/*`，用完即删
- `develop`：日常开发；未上线前的问题直接在此修复；**随时/每天 `git push`**，不限完成度（云端备份）
- `master`：稳定主线；某个模块在 `develop` 联调通过后合入 `master` 并 `git push`
- 发版：在稳定的 `master` 节点打 tag（如 `v1.0.0`），`develop` 继续开发；部署与回滚以 tag 为锚点
- 线上 bug：从 `master`（或对应 tag）切 `hotfix/vX.Y.Z` → 修复验证 → 合回 `master`（打新 tag）**并合回 `develop`** → 删除 hotfix 分支
- 回滚：用 `git revert` 与发布 tag，禁止 `reset --hard` 强推已发布的 `master` 历史
- 常用命令见 `BRANCHING_WORKFLOW.html` 底部速查表

## 项目背景与约定

- 产品定义（README 定稿）：48 道原创趣味题，四维度「人际与边界 / 思维与认知 / 内在判断 / 行动与节奏」，匹配 16 种水果人格；含个性化人格解析与暖心彩蛋、专属人格结果长图（支持保存与分享）
- 技术栈：**React + TypeScript + Vite**；下一步还包括后端 API 与跨域（CORS）处理
- 开发方式：用户已确认可直接由助手开发，无需先安装 IDE
- 流程约定：阶段完成后把关键结论写入本 `PROGRESS.md`

## 本机环境与已完成的配置

- macOS；Git 2.39.2 (Apple Git-143)；VS Code 已安装 `/Applications/Visual Studio Code.app`
- `credential.helper = osxkeychain`（系统级 `/Library/Developer/CommandLineTools/usr/share/git-core/gitconfig`）
- `git user.name = littlecheng0824-hash`、`user.email = little.cheng0824@gmail.com`（全局 + 本仓库）
- `.gitignore` 已忽略 `.DS_Store`、`.env*`、`node_modules/`、`dist/`、`build/`、`.workbuddy-ai/`
- `code` 命令不在 PATH（可在 VS Code 执行 "Install 'code' command in PATH"）；`gh` 未安装；`~/.ssh` 未创建（SSH key 暂不生成，HTTPS 钥匙串凭证已够用）
- 远程已完成首次推送，默认分支改为 `master` 并删除 `main`

## 阶段进展 · 前端可玩版（2026-12-27 晚）

- 已落地技术栈：React 18 + TypeScript + Vite 5 + `html-to-image`；`npm run build`（含 `tsc --noEmit`）通过
- 题库与算法（`src/data/questions.ts`、`src/data/personalities.ts`、`src/lib/scoring.ts`）：
  - 48 道原创题，每题聚焦一个主维度、4 个选项含 2 正 2 负；每维度 12 题，得分范围 -12 ~ +12
  - 编码 `social*8 + cognitive*4 + judgment*2 + rhythm*1`（各维度 `score >= 0` 记 1），对应 16 型水果人格
  - 已验证：全选高分极 → 苹果(15)、全选低分极 → 椰子(0)，随机模拟 16 型均可触达
- 页面流程（`src/App.tsx`、`src/components/*`）：欢迎页（可填昵称）→ 答题页（进度条、上一题、选后自动跳下一题）→ 结果页（四维切片、解析、隐藏天赋、暖心彩蛋、推荐搭配、结果长图保存/分享、再测一次）
- 视觉为临时「水果奶油」占位主题，等待用户视觉稿到位后再逐页还原；本阶段不依赖视觉稿
- 本地预览：`npm run dev` → `http://127.0.0.1:5173`

## 当前待办

1. ~~在 `develop` 搭建 React + TypeScript + Vite 项目骨架~~（已完成）
2. ~~设计 48 道题、四维度与 16 型人格的数据模型及匹配算法~~（已完成）
3. 按用户视觉稿还原页面样式与交互细节
4. 实现后端 API，配置 CORS，联调结果统计/分享等服务端能力
5. 模块联调通过后合入 `master` 并 push；稳定版打 tag
