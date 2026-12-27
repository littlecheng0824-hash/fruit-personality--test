# 项目进度 · 水果人格测试

> 本文件用于跨会话交接：每完成一个阶段，写入关键结论，新会话直接读取续接。

## 阶段 0：环境交接（2026-12-27）

### 本机环境（已实测核对）
- macOS，工作区：`/Users/apple/WorkBuddy AI/spaces/2026_12_27_16-27-05`
- Git 2.39.2 (Apple Git-143)
  - `credential.helper = osxkeychain`（来自系统级 `/Library/Developer/CommandLineTools/usr/share/git-core/gitconfig`）
  - `init.defaultbranch = main`（同上）
  - 全局 `~/.gitconfig` 仅有 `safe.directory = *`
- VS Code 已安装：`/Applications/Visual Studio Code.app`

### 尚未配置
- `git user.name` / `user.email` 未设置 → 无法创建提交（需用户提供，勿臆造）
- `code` 命令不在 PATH（可在 VS Code 执行 "Install 'code' command in PATH"，或直接拖文件夹打开）
- `gh` CLI 未安装
- `~/.ssh` 不存在，未配置 SSH key

### 本阶段动作
- 已在当前工作区执行 `git init`（本地版本管理：init / 提交 / 分支 / 回滚可直接开工；系统默认分支 `main`，2026-12-27 按用户要求改名为 `master`）
- 已配置 git 身份（全局 + 本仓库）：`user.name = littlecheng0824-hash`、`user.email = little.cheng0824@gmail.com`
- 添加 `.gitignore`（忽略 `.DS_Store`、`.env*`、`node_modules/`、`dist/`、`build/`、`.workbuddy-ai/`）
- 完成首次提交 `d9bd1af`：`chore: init repo and record environment handover`，工作区干净
- 创建 `PROGRESS.md` 记录交接结论

### 结论与阻塞点
- **可直接开工**：本地版本管理、前后端代码开发
- **推送远程前需补凭证**（三选一）：确认钥匙串 HTTPS 凭证、配置 SSH key、或安装 `gh` 并登录
- **SSH 密钥决策（2026-12-27）**：暂不生成。用户只做本地开发时无需密钥；到真正推送时再选最省事的授权方式（网页授权或 SSH key）。助手写入 `~/.ssh` 被权限策略拒绝，未生成任何密钥文件；用户也未在终端自行生成。
- **用户 GitHub 账号**：`littlecheng0824-hash`（显示名 little.cheng，2026-12-13 加入，截至 2026-12-27 无公开仓库；公开主页可访问，私有仓库不可见）
- **视觉稿分工**：用户已在另一个窗口处理视觉稿，本会话/后续开发会话无需等待或制作视觉稿；新会话直接以 `PROGRESS.md` 为起点接续即可
- **当前阻塞**：无（视觉稿不由本链路负责）；若需首次 git 提交，仍需用户提供 `user.name` / `user.email`

### 项目背景与约定
- 项目：水果人格测试（小项目）
- 视觉稿：由用户在独立窗口处理，不在本链路待办内
- 下一步：前端 + 后端开发及跨域（CORS）处理
- 开发方式：用户已确认可直接由助手开发，无需先安装 IDE
- 流程约定：阶段完成后把关键结论写入本 `PROGRESS.md`，便于新会话直接读取续接

### 分支策略（2026-12-27 定稿）
- 采用「精简 Git Flow」：**不设常驻 release 分支**，日常只有 `master` + `develop` 两条分支，临时按需切 `hotfix/*`
- `master`：稳定可上线版本，永不直接提交；每次合入后打 tag（如 `v1.0.0`）
- `develop`：日常开发分支（当前 HEAD）；开发期 bug 直接在此修复
- 发版：`develop` 验证通过 → `git switch master && git merge --no-ff develop && git tag -a vX.Y.Z -m "..."`
- 线上 bug：从 `master`（或对应 tag）切 `hotfix/vX.Y.Z` → 修复验证 → 合回 `master`（打新 tag）**并**合回 `develop` → 删除 hotfix 分支
- 回滚：用 `git revert` 与发布 tag，禁止 `reset --hard` 强推已发布历史
- `release/*` 仅在「一边发版冻结、一边 develop 已开始下一版」时才临时切出，用完即删；本项目暂不使用

### 下一步待办
1. 用户提供 `git user.name` 与 `user.email` 以便首次提交
2. 确定技术栈与前后端目录结构，完成题目/结果数据模型与接口设计
3. 实现前端页面与后端 API，配置 CORS
4. 提交首个版本；如需远程推送，先补凭证
