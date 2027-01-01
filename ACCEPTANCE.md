# 水果人格测试 · 项目验收基准（依据《Vibe Coding 项目验收标准制定规范 V1.0》）

> 制定日期：2027-01-01。本文件是开发自测、独立测试与产品验收的共同依据。
> AI 可在开发过程中补充具体测试用例，但不得擅自改变产品已确认的业务规则与验收要求。

## 0. 项目风险定级与测试深度

- **风险定级：中高**。涉及付费权益发放（小红书售卖链接），支付在小红书侧、H5 零支付节点，本项目的「商业流程」= 发链接 → 激活 → 扣次 → 出结果 → 过期回看。
- 重点验证对象（规范第五节第 4 条）：扣次准确性、并发防超卖、时效判定、结果保存与回看。
- 测试方式以**接口真实调用 + 真实浏览器操作**为准，测试结果必须来自真实执行（规范第五节第 6 条）。

## 1. 测试环境与边界

| 项 | 值 |
|---|---|
| 前端（正式域） | `https://lilorange.cn`（Cloudflare Pages `fruit-pass-h5`） |
| 后端 API（正式域） | `https://api.lilorange.cn`（Workers，production D1） |
| 测试数据 | QA 批次 `qa-prod-1230` 共 3 条，`max_uses=1000`，明文 `~/fruit-pass-tokens/tokens-export-qa-prod-1230.txt`（0600） |
| 红线 | 仅操作 `qa-prod-1230` 批次；不动真实卡密；**开卖前必须作废该批次并清理测试数据** |
| 权威契约 | 后端 `docs/backend-plan-v1.3.2.md` 第 6/7/9 章（POST status/activate/deduct + GET result） |

## 2. 产品验收标准

### 2.1 必须实现的核心功能
1. 带 `?t=<token>` 打开 H5 → 状态校验 → 激活 → 48 题答题 → 出结果 → 回看，全链路可用。
2. 激活成功后地址栏清除 `?t=`（保留其他 query 如 sharecode）。
3. 答题流程：48 题、五级选项、漏答校验、进度条按真实题号推进。
4. 结果页：主人格正确展示（名称/昵称/口头禅/关键词/行为画像/性格共鸣/底部金句），暖心彩蛋留空占位。
5. 「再测一次」走新会话、扣新额度；刷新结果页凭 `result_id` 回看不扣次。

### 2.2 业务规则（已确认，不得变更）
- 一单一链、不重叠；链接不绑人，额度与 72h 由拿到链接的人共享、先到先得。
- 正式产品规则：每链接 3 次、打开后 72h、发货后 7 天未打开作废（QA 测试链接放宽到 1000 次仅为测试便利）。
- 扣次口径：打开/中途退出/回看不扣；提交最后一题出结果扣 1。
- `first_open_at`、已用次数、过期判定全部由服务端权威写入与判定。

### 2.3 交互与体验
- 375×1140 基准，不同手机宽度等比自适应、不失真、无横向溢出、适配安全区。
- 异常文案可理解：链接无效/过期/用尽/网络超时（12s 超时兜底）均有对应提示。
- 无 token 打开可进入纯前端演示模式。

### 2.4 商业流程完整性
- H5 内无支付入口、无价格信息（零支付节点）。
- token 无效/过期/用尽时不展示测试内容。

## 3. 技术验收标准

### 3.1 接口测试（P0，真实 HTTP 调用 `api.lilorange.cn`）
| # | 用例 | 预期 |
|---|---|---|
| T01 | `POST /api/status` 有效 token | 200，返回 `status/used_count/remaining/max_uses` |
| T02 | `GET /api/status` | 405 METHOD_NOT_ALLOWED |
| T03 | 无/非白名单 Origin 调业务接口 | 403 ORIGIN_NOT_ALLOWED，不返回业务数据 |
| T04 | 无效 token | 400/404，错误格式 `{error:{code,message,request_id}}` |
| T05 | `POST /api/activate` 首次激活 | 200，写 `first_open_at`、签发 `session_id` |
| T06 | 同 `activation_request_id` 重复激活 | 幂等返回原 `session_id`，不重置计时 |
| T07 | 新 `activation_request_id` 再激活 | 新 `session_id`，共享额度 |
| T08 | `POST /api/deduct` 有效提交 | 200，返回 `result_id`、`used_count+1`、同事务写 `results` |
| T09 | 同 session 同 payload 重复提交 | 幂等恢复 `recovered:true`，不重复扣次 |
| T10 | 同 session 不同 payload | 409 PAYLOAD_CONFLICT |
| T11 | 无效/伪造 `session_id` | 409 SESSION_INVALID |
| T12 | **并发扣次防超卖**：额度仅剩 1 时 N 路并发 deduct | 恰好 1 路 200，其余 `QUOTA_EXHAUSTED`/`CONCURRENT_CONFLICT`，`used_count` 不超上限 |
| T13 | 额度用尽后 deduct | 409 QUOTA_EXHAUSTED 优先于 EXPIRED |
| T14 | 额度用尽后 activate | 410 EXPIRED |
| T15 | `GET /api/result` 有效 result_id | 200，返回完整 payload；过期/用尽后仍可回看 |
| T16 | 伪造/他人 app 的 result_id | 403 APP_MISMATCH 或 404，不泄露存在性 |
| T17 | CORS 预检 | 白名单 Origin 204+ACAO；非白名单无 ACAO |
| T18 | 请求体超限（>8192B） | 413 PAYLOAD_TOO_LARGE |
| T19 | 限流 | 高频调用触发 429 RATE_LIMITED |
| T20 | 安全响应头 | `no-store`/`nosniff`/`Vary: Origin`/`X-Request-Id` 齐全 |

### 3.2 安全测试（按风险裁剪，P0 部分）
- token 明文仅允许出现在 `POST /api/status`、`POST /api/activate` 的 body；URL、日志、前端控制台不得出现。
- `credentials: 'omit'`、`cache: 'no-store'`；响应不含 SQL/堆栈。

### 3.3 功能测试（前端，真实浏览器）
- 全链路：status → activate（清地址栏）→ 48 题 → deduct → 结果页 → 刷新回看 → 再测一次。
- 响应式：320/375/414/桌面多宽度截图对照，`scrollWidth === innerWidth`。
- `npm run build` 通过。

### 3.4 单元/集成测试（已执行，复核即可）
- 后端：单测 49/49、本地集成 48/48 + staging 端到端 44/44（历史记录）；本次以线上真实域复验 P0 用例为准，不重复搭本地环境。

## 4. 上线验收标准
- [ ] production 配置正确：`api.lilorange.cn` 健康检查 200，CORS 白名单仅含 `https://lilorange.cn` 与已授权域名。
- [ ] 核心业务流程在正式域全链路通过（T05/T08/T15 对应的用户路径）。
- [ ] 结果数据正确保存：`results` 可回看，`payload_json` 完整。
- [ ] 异常兜底：前端 12s 超时文案；后端错误码统一格式。
- [ ] 备份与回滚：production D1 已有导出备份（`~/fruit-pass-tokens/backup/`）；Worker 回滚用版本回退；前端回滚用 Pages 上一部署。
- [ ] **开卖前阻断项清理**：作废 `qa-prod-1230` 测试批次并清理测试数据；正式卡密批次生成（默认 3 次）；题库重复（1/3/10、25/26、31/32、44/45）待产品决定（不阻断，但需知悉）。

## 5. 阻断上线的问题定义
以下任一出现即不上线：
1. 扣次多扣/少扣/幂等失效（同一提交重复扣次）。
2. 并发超卖（used_count 超过 max_uses）。
3. 过期/用尽判定失效（过期链接仍可测试、用尽链接仍可扣次）。
4. 结果丢失或无法回看。
5. token 明文泄露到 URL/日志/控制台。
6. 正式域出现支付入口或价格信息。

## 6. 交付记录方式
简单版：问题清单（描述/复现步骤/严重度/状态）+ 每轮回归结果，记录于本工作区 `TEST-REPORT.md`；阶段结论同步 `PROGRESS.md`。
