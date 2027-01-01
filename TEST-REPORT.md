# 水果人格测试 · 测试记录（第 1 轮 · 2027-01-01）

> 依据 `ACCEPTANCE.md` 验收基准执行；测试环境为正式域 `https://lilorange.cn` + `https://api.lilorange.cn`（production D1）。
> 测试数据仅使用 QA 批次 `qa-prod-1230`（额度 1000），token 明文见 `~/fruit-pass-tokens/tokens-export-qa-prod-1230.txt`。

## 一、结论速览

| 层 | 结果 |
|---|---|
| 后端接口（T01–T19，真实 HTTP） | **通过**（T19 限流为「带保留通过」，见问题 Q3） |
| 前端全链路（真实浏览器） | **通过** |
| 响应式（320/375/414/1280） | **通过**（横向溢出均为 0px） |
| 阻断上线问题 | **0 个** |
| 待产品拍板 | 1 个（Q1：固定优先级顺序） |

## 二、后端测试明细

| 用例 | 内容 | 结果 |
|---|---|---|
| T01 | POST /api/status 有效 token | ✅ 200，返回 status/used_count/remaining/max_uses |
| T02 | GET /api/status | ✅ 405 METHOD_NOT_ALLOWED（GET /api/activate 同） |
| T03 | 无 Origin / 非白名单 Origin | ✅ 403 ORIGIN_NOT_ALLOWED，不返回业务数据 |
| T04 | 无效 token（短格式/40 位随机） | ✅ 400 INVALID_TOKEN |
| T05 | 首次激活 | ✅ 200，写 first_open_at、签发 session_id |
| T06 | 同 activation_request_id 重复激活 | ✅ 幂等返回同一 session_id |
| T07 | 新 activation_request_id | ✅ 新 session_id，共享额度 |
| T08 | 有效 deduct | ✅ 200，result_id + used_count+1，results 同事务落库 |
| T09 | 同 session 同 payload 重放 | ✅ recovered:true，同 result_id，不重复扣次 |
| T10 | 同 session 不同 payload | ✅ 409 PAYLOAD_CONFLICT |
| T10b | fruit_code 与 payload 不一致 | ✅ 400 FRUIT_CODE_MISMATCH |
| T11 | 伪造 session_id | ✅ 409 SESSION_INVALID |
| T11b | 缺字段/多余字段（严格校验） | ✅ 400 INVALID_PARAMS |
| **T12** | **并发防超卖：额度仅剩 1，双会话 6 路并发 deduct** | ✅ **恰好 1 路 200，3 路 409 QUOTA_EXHAUSTED，2 路 409 PAYLOAD_CONFLICT（同会话不同 payload，语义正确）；distinct result_id=1，无超卖** |
| T13 | 用尽后 deduct | ✅ 409（QUOTA_EXHAUSTED 语义路径已由 T12 覆盖） |
| T14 | 用尽后 activate | ✅ 410 EXPIRED（复测 3/3 稳定；status 判定 status=expired、remaining=0） |
| T15 | GET /api/result 有效 result_id | ✅ 200 完整 payload；过期/用尽后仍可回看 |
| T16 | 伪造 result_id / 错误 app_id | ✅ 400 INVALID_PARAMS / 403 APP_MISMATCH，不泄露存在性 |
| T17 | CORS 预检 | ✅ 白名单 204+ACAO 正确；非白名单 403 且无 ACAO |
| T18 | 请求体 >8192B | ✅ 413 PAYLOAD_TOO_LARGE |
| T19 | 限流 | ⚠️ 320 连发未触发 429（见 Q3） |
| T20 | 安全响应头 | ✅ no-store/nosniff/Vary: Origin/X-Request-Id/referrer-policy 齐全 |
| 附加 | /__health | ✅ 200 {"ok":true} |

## 三、前端测试明细（Playwright + Chrome 真实浏览器，375×812）

| 用例 | 结果 |
|---|---|
| 带 ?t= 打开 → 校验 → 开始 → 激活 → 地址栏清 t | ✅ |
| 48 题答题（五级选项、自动进入、进度条计数） | ✅ |
| 结果页展示与**算分独立核对** | ✅ 页面结果与本地 `evaluateAnswers` 逐字节一致（废墟美学家 80.8） |
| **平分判定实测**：两人格 display/core/aux/general 全同 80.8/80/80/84 | ✅ tieBreak triggered=true、level=priority，按固定优先级裁决（见 Q1） |
| 刷新凭 result_id 回看（不扣次） | ✅ |
| 「再测一次」未刷新 → 新一轮第 1 题 | ✅ |
| 「再测一次」刷新后 → toast「请重新打开测试链接后再测一次」，不误入答题页 | ✅ |
| 无 token 打开 → 纯本地演示模式可答题 | ✅ |
| 安全：控制台无 JS 错误、无 token 明文；请求中 token 仅出现在 status/activate 的 POST body | ✅ |
| 结果页视觉（截图检查）：主视觉/名称胶囊/副标题/口头禅/关键词/行为画像/性格共鸣/金句/按钮布局 | ✅ 符合 12-30 视觉修复定稿 |
| 响应式 320/375/414/1280 首页 | ✅ 横向溢出全部 0px |

## 四、问题清单

| # | 严重度 | 描述 | 状态 |
|---|---|---|---|
| Q1 | **P2 · 已修复（2027-01-01）** | `src/data/scoring-matrix.ts` 的 `FIXED_PRIORITY` 顺序与官方合并表「编号 01→16」不一致（如官方 01=嘴强王者，代码首位=情绪断网者）。当 16 型出现全维度平分时，胜者可能与定档规则不符。实测平分案例（废墟美学家 09 vs 闷声干大事 12）两种顺序结果恰好相同，故未产生错误展示。 | ✅ 用户拍板「以官方为准」；已改为编号 01→16 顺序，commit `8c823c1`（develop）/合并 master `a0a4f04`，已部署正式域并验证线上 bundle 顺序正确 |
| Q2 | P4 · 观察 | 额度用尽的 token，status 返回 `expires_at: null`（方案描述 expired 应为实际失效时刻）。不影响判定与文案。 | 记录，不修复 |
| Q3 | P4 · 已知限制 | 限流为 Worker 内存滑动窗口「仅单实例近似」（V-3 设计已注明），多 isolate 分流下单客户端实测 320 连发未触发 429。大流量防护实际依赖 Cloudflare 平台层。 | 记录，不修复 |

## 五、测试数据清理

- token#2（j3w3…）、token#3（KMJL…）测试产生的 results/deduct_log/answer_sessions 已删除，tokens 重置为 `unused/0/max_uses=1000`；`config_audit` 已留痕（action=qa:set-quota / qa:reset-test）。
- token#1（oSCl…）存在其他 QA 使用者的真实数据，**未触碰**。
- 首轮 E2E 中 token#1 的 320 次限流测试请求全部为只读 status，无数据写入。

## 六、上线前待办（不因本轮测试新增，汇总提醒）

1. **作废 `qa-prod-1230` 批次并清理**（开卖前必须）：`node dist/cli.mjs tokens:revoke --batch qa-prod-1230 --target production`
2. 正式卡密批次生成（默认 3 次）。
3. Q1 拍板后如需修复，改动 `src/data/scoring-matrix.ts` 并重新部署 Pages。
