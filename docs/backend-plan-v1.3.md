# 水果人格测试后端技术设计方案 V1.3

> 基于 `docs/backend-plan-v1.2.md` 修订，**状态：待审查，暂不编写 Worker 项目代码**。
> 修订依据：用户 2026-12-28《水果人格测试｜后端技术方案 V1.3 修改任务书》（第三轮技术审查）。
> 定位：可交开发人员按文档直接实施；关键逻辑给出明确执行顺序、SQL 与伪代码，不靠实现者猜测。
> 仓库：独立私有仓库 `https://github.com/littlecheng0824-hash/fruit-pass-api.git`（本地 `/Users/apple/WorkBuddy AI/spaces/fruit-pass-api`，分支 `master` + `develop`）。
> **口径优先级**：本文件覆盖 V1.2 / V1.1 / V1 的一切冲突口径；未冲突的正确设计继续保留，不作删减，不重新设计架构。
> **任务书说明**：任务书「四、其他工程问题」标题下无具体条目，本版未擅自扩充该节内容；其余 P0、P1 项目已逐项处理（见第 0 章对照表）。

---

## 0. 修改总览

### 0.1 V1.3 相对 V1.2 的修改（逐项对照任务书）

| # | 任务项 | V1.2 的问题 | V1.3 的处理 | 章节 |
|---|---|---|---|---|
| P0-1 | 扣次事务 SQL 顺序与外键冲突 | 先插 `deduct_log`（外键引用 `results`），后插 `results`，默认立即检查外键时正常扣次会失败；catch 把所有约束错误一锅端当并发冲突 | 改为 **① 条件扣次 → ② 插 `results` → ③ 插 `deduct_log` → ④ 消费 session → ⑤ `tx_guard` 断言**；保留条件扣次、幂等与整批回滚；新增 `classifyDbError()` 精确区分幂等唯一键冲突、`tx_guard` 断言失败、外键错误与其他异常；扩充 T17 与 T24–T30 | 第 10、18 章 |
| P0-2 | 多人共享链接复用同一 session | `POST /api/activate` 默认复用未消费 session，A/B 拿到同一 `session_id`，B 提交触发 `PAYLOAD_CONFLICT` | **每次独立激活必建独立 session**；新增 `activation_request_id`（前端生成并存 `sessionStorage`）+ `UNIQUE(token_hash, activation_request_id)`；同浏览器重试返回原 session，不同用户/不同激活请求获得独立 session；3 次额度仍由 `tokens.used_count` 共享；新增 T31–T37 | 第 5、6.3、8、18 章 |
| P1-1 | 多 app CORS 预检 | OPTIONS 不携带 Token，无法定位 app；未说明 Origin 与具体 app 的绑定校验 | OPTIONS 按 `Origin` 查 active apps 白名单决定是否放行预检；POST/GET 定位 `app_id` 后**再次校验该 Origin 属于该 app**，否则 `403 ORIGIN_NOT_ALLOWED`；明确 CORS 不代替身份认证 | 第 6.1、12.2 章 |
| P1-2 | app 禁用缓存延迟 | `apps` 内存缓存 30 s，禁用后仍可访问 | **取消 `apps` 配置缓存**，关键请求每次实时读 `apps` 行；`apps:disable` 立即生效，0 秒延迟 | 第 12.1、12.2 章 |
| P1-3 | CLI 明文 Token 命令行参数 | `--token <明文或完整URL>` 进入 Shell history / 进程参数 | **禁止命令行传明文 Token**；一律 `--hash <SHA-256 或前8位>`；必须明文时用 `--stdin` / `--file`（0600）/ `--prompt` 隐藏输入；日志只输出前 8 位 | 第 15、16.1 章 |
| P1-4 | 跨 app 组合归属约束 | 子表仅分别关联 `token_hash` 与 `app_id` | `tokens` 加 `UNIQUE(token_hash, app_id)`；子表补**组合外键** `(token_hash, app_id)`、`(session_id, token_hash, app_id)`、`(result_id, token_hash, session_id, app_id)`；所有查询/写入强制带 `app_id` | 第 5.4–5.8、12.2 章 |
| P1-5 | 前后端 payload 实际核对 | 仅凭文档声称对齐，未核对真实前端代码 | 已核对 `src/types.ts`、`personalities.ts`、`fruit-scoring.ts`、`calculator.ts`、`Result.tsx`；输出字段对照表；**修正 `coreRate/auxRate/generalRate` 为 0–100（V1.2 误写 0–1）**；前端尚无 API 提交与 `canonicalJson` 实现，明确标记待联调 | 第 13.6 章、附录 A |

### 0.2 V1.2 相对 V1.1 的修改（继续有效）

| # | 修改项 | V1.1 的问题 | V1.2 的处理 | 章节 |
|---|---|---|---|---|
| M1 | 幂等检查顺序 | 先判 `session.consumed_result_id` / 过期，导致首次响应丢失后重发返回 `SESSION_INVALID` | 先归属 → 查 `deduct_log` 历史成功记录 → 比对 `payload_hash` → 无历史才检查有效期/额度 | 第 9、10 章 |
| M2 | 扣次事务一致性 | 依赖 `changes()` 守卫 + `batch()` 结束后 TS 检查 `meta.changes`，第 4 条 0 行时无法回滚 | 同一 `batch()` 内末尾增加 **`tx_guard` 断言语句**，业务不变量不成立即插入违反 `CHECK` 的哨兵行，由 D1 自身报错回滚整批 | 第 10 章 |
| M3 | 7 天 / 72 小时规则冲突 | `activate` / `status` / `deduct` / Cron 仍对已激活凭证叠加 `delivered_at + 604800` | 统一状态函数：**未激活看 `delivered_at + 7d`，已激活只看 `first_open_at + 72h`**，Cron 同步删除该条件 | 第 7、14 章 |
| M4 | 发货时间精度 | 推荐 `--batch` 整批统一标记，与一单一链、不同时刻发货冲突 | `delivered_at` 必须代表实际发货时刻；平台导出逐条导入 / CLI 逐条标记；批次标记需显式确认同时发货；防重复/防改历史 + 审计表 | 第 7、15 章 |
| M5 | Token URL 泄露 | `GET /api/status?t=` 将 Token 放入 URL | 全部改为 `POST` + JSON body；地址栏清理；日志脱敏；后续只用 `session_id` | 第 6、16 章 |
| M6 | 多 `app_id` 隔离 | 仅有 `app_id` 字段，无配置与授权来源 | 新增 `apps` 配置表 + `payload.schema_version`，归属一律从库内反查，客户端传 `app_id` 不可信 | 第 5、12、13 章 |
| M7 | payload 结构缺失 | 第 6.3 节引用「第 7 节字段清单」但该清单不存在 | 按前端 `src/types.ts` 实际字段补齐完整字段表、类型、必填、长度、校验规则与 `payload_hash` 算法 | 第 13 章 |
| M8 | 工程技术规范 | 选型与部署描述不足 | 明确 Zod / Vitest / Wrangler / migrations / CI，三环境隔离、请求 ID、脱敏日志、Time Travel 备份与恢复演练 | 第 2、19、20 章 |

### D1 能力边界（已查证 Cloudflare 官方文档，2026-12-28）

| 能力 | 官方结论 | 本设计如何服从 |
|---|---|---|
| 显式事务 | 拒绝 `BEGIN` / `COMMIT` / `ROLLBACK` / `SAVEPOINT` / `RELEASE` / `ROLLBACK TO`（Worker binding 与 REST API） | 绝不使用显式事务语句 |
| `batch()` | 「runs the statements in order in one SQLite transaction and commits them together. **If a statement fails or D1 cannot commit the transaction, none of the changes in the batch take effect.**」 | 全部写操作放进同一个 `batch()`，靠**语句失败（约束违例）**触发整批回滚 |
| `UPDATE` 匹配 0 行 | 「An `UPDATE` whose `WHERE` clause matches no rows still succeeds. It does not cause D1 to roll back the batch.」 | 不依赖 0 行自动回滚；末尾 `tx_guard` 断言把「不变量不成立」转成 `CHECK` 约束失败 |
| 条件原子更新 | 官方推荐单条 `UPDATE ... WHERE ... RETURNING ...`，`first()` 返回 `null` 表示未命中 | 用于激活时的 `first_open_at` 抢占（单语句自带原子性） |
| 约束回滚 | 官方 Multi-write atomic `batch()` 示例：`CHECK (balance >= 0)` 失败时 D1 回滚整个 batch | `tx_guard.guard CHECK (guard = 1)` 是同一机制的显式化 |
| PRAGMA | 仅作用于当前事务；支持 `foreign_keys`、`defer_foreign_keys`、`foreign_key_check` 等 | 依赖 D1 默认外键/CHECK 强制，migration 后跑 `PRAGMA foreign_key_check` 验证 |
| 时间旅行 | 始终开启；免费版 7 天、付费版 30 天；恢复原地覆盖且可撤销 | 生产建议付费版换 30 天窗口；恢复演练只在 staging 做 |

**待验证标记（不编造结论）**：
- **V-1**：`tx_guard` 哨兵断言在真实 D1 与本地 Miniflare 中均须由集成测试 T17 / T28 实测确认「第 ④ 条 0 行 → 第 ⑤ 条 CHECK 失败 → 前 ④ 条全部回滚」，且 P0-1 新 SQL 顺序下正常扣次不触发外键错误。机制依据官方文档已明确，但具体 SQL 组合需双环境验证。
- **V-2**：D1 外键约束（含 P1-4 新增的**组合外键**）默认 enforcement 状态与 `PRAGMA foreign_keys` 当前事务作用域，需在阶段 2 用 `PRAGMA foreign_key_check` 与外键违例测试确认；应用层仍显式校验全部归属，不把数据完整性完全寄托于外键。
- **V-3**：免费版 Worker 内存滑动窗口限流仅为单实例近似，无全局一致性保证；如需严格全局限流需付费 Cloudflare Rate Limiting（见第 16 章）。
- **V-4（待联调）**：前端当前仓库**尚未实现任何 `/api/*` 调用、`canonicalJson` 或 `payload_hash`**（已用全文检索确认），因此「前端实际提交的数据结构」与「双端 hash 一致性」无法在文档阶段完成核对，必须在阶段 9 前端接入时按第 13.6 节对照表逐项联调验证。

---

## 1. 项目目标与系统边界

### 1.1 目标

为小红书售卖的「水果人格测试」链接提供**可复用、安全、低运维**的付费凭证服务：一单一链、凭证激活计时、3 次额度与幂等扣次、结果安全存储与过期回看。同一套服务通过 `app_id` 通用化，后续新增小测试产品只加配置，不改核心凭证逻辑。

### 1.2 已锁定产品规则（不可变更）

1. 一单一链：每笔订单对应一条独立使用链接。
2. 链接允许转发，持有链接的人均可使用，不绑定用户身份。
3. 每条凭证共享最多 3 次使用机会（先到先得）。
4. 首次激活后 72 小时内有效。
5. 发货后 7 天内未打开、未激活，自动作废。
6. 前端计算水果人格测试结果，后端不重新计算人格分数。
7. 后端负责凭证管理、激活、使用次数控制、有效期管理、结果存储。
8. 结果通过独立 `result_id` 回看，即使原 Token 过期也可查看已生成结果。
9. 当前阶段不开发管理后台（仅本地受控 CLI）。
10. 当前阶段不增加 AI 解读服务。

**第 4 与第 5 条的关系（强制口径）**：未激活凭证从 `delivered_at` 起 7 天内可激活；已激活凭证只从 `first_open_at` 起 72 小时内可用，**不再受 `delivered_at + 7d` 约束**；第 6 天激活后仍可完整使用 72 小时；`used_count` 达到 3 立即失效。

### 1.3 系统边界

| 属于后端 | 不属于后端 |
|---|---|
| Token 生成/摘要存储/发货标记与作废 | 小红书订单、支付、自动发货工具本身 |
| 激活、会话签发、有效期与额度判定 | 人格算分、题库、分数解释 |
| 扣次事务、幂等、结果存储与回看 | 用户行为埋点、页面停留时长 |
| 多 `app_id` 配置隔离、CORS 白名单、审计 | 管理后台、AI 解读、严格全局限流 |

---

## 2. 技术选型

| 层 | 选型 | 说明 |
|---|---|---|
| 前端（既有） | React 18 + TypeScript + Vite 5 | 前端仓库保持不变，仅按本契约调用 API |
| 后端运行环境 | Cloudflare Workers | 无服务器、边缘部署、免费版起步 |
| 后端语言 | TypeScript（strict） | `wrangler types` 生成绑定类型 |
| 数据库 | Cloudflare D1（SQLite） | 不用 KV（写入额度低且非强一致） |
| 本地开发与部署 | Node.js 20+ / npm / Wrangler v3.4+ | `wrangler dev` 本地 D1，`wrangler d1 migrations apply` |
| 自动化测试 | **Vitest** | 单元 + 集成测试；本地 D1 由 Miniflare 提供，真实 D1 跑 T17/T22 冒烟 |
| 数据校验 | **Zod** | 见下文选型理由 |
| 数据库结构管理 | SQL migrations（`migrations/0001_init.sql`） | 只增不删，版本化 |
| 代码仓库 | GitHub（私有） | `master` + `develop` |
| CI | GitHub Actions | 至少 `typecheck` + `vitest run` + `wrangler deploy --dry-run` |

**Zod vs Valibot 选择：选 Zod**
- `.strict()` 默认拒绝未知字段，直接满足 payload 白名单要求；`.superRefine()` 便于表达跨字段约束（如 `fruit_code === payload.personality.slug`）。
- `z.infer<typeof Schema>` 可直接推导 TS 类型，与前端 `Personality` 类型对齐，减少双端漂移。
- Workers 生态成熟、文档与示例充分；payload ≤ 8 KB，Zod 的体积劣势在冷启动上可忽略（若实测冷启动 > 50 ms 再评估 Valibot）。
- 校验代码集中在 `src/validation/`，后续若更换库不影响业务层。

---

## 3. 总体架构

```
小红书自动发货工具
   │  明文 URL 清单（离线导入，明文不落库）
   ▼
[用户] ── 打开 H5 (?t=TOKEN) ──▶ 前端 React H5
   │                                 │
   │  ① POST /api/status {t}          │ 只读，不启动 72h
   │  ② POST /api/activate {t}        │ 写 first_open_at、签发 session_id
   │     └─ history.replaceState 清理 URL
   │  ③ 答题（前端算分）
   │  ④ POST /api/deduct {session_id, fruit_code, payload_json}
   │     └─ 同事务：扣次 + deduct_log + results + 消费 session
   │  ⑤ GET /api/result?result_id=    │ 过期后仍可回看
   ▼
Cloudflare Worker（单一部署，按 apps 表路由配置）
   ├── 公共层：request_id / CORS 白名单 / 安全响应头 / 限流 / 日志脱敏 / 错误码
   ├── 业务层：status / activate / deduct / result / cron
   ├── 校验层：Zod（ apps.fruit_code_set、payload_schema_version、请求体）
   └── 数据层：D1（tokens, answer_sessions, results, deduct_log, apps, tx_guard, delivery_audit, config_audit）
本地受控 CLI（wrangler d1 execute / 本地 Node CLI）：tokens:* / apps:* / db:*
```

**部署形态**：一个 Worker、一个 D1 数据库绑定（`DB`），按环境分 staging / production 两个独立 D1 实例；不做微服务、不引入 Redis / MySQL / Docker / Kubernetes / 公网管理接口。

---

## 4. 核心业务流程

### 4.1 发货与激活主流程

1. 本地 `tokens:generate` 生成 200 条 128-bit 随机 token（base64url），明文只写本地导出清单；D1 仅存 `SHA-256(token)`，`delivered_at = NULL`。
2. 明文清单导入小红书自动发货工具；每笔订单实际发货后，按订单/卡密逐条记录 `delivered_at`（优先平台导出，其次 CLI 逐条标记）。
3. 用户打开 `?t=TOKEN` 落地页：前端 `POST /api/status` 只读查询，**不启动倒计时**；若 `unused` 且已发货展示「开始测试」，否则展示对应过期/未发货提示。
4. 用户点「开始测试」→ `POST /api/activate`：服务端条件更新 `first_open_at`、签发 `session_id`；前端立即 `history.replaceState(null, '', location.pathname)` 清除 URL 中的 token，并将 `session_id` 存入 `sessionStorage`。
5. 用户答 48 题，前端算分得到 `fruit_code` 与 `payload_json`。
6. 提交最后一题 → `POST /api/deduct`：幂等优先 → 校验 → 单次 `batch()` 扣次并保存结果，返回 `result_id`。
7. 结果页与「再测一次」：再测一次由前端生成**新的 `activation_request_id`** 再 `POST /api/activate`，签发独立新会话并扣 1 次额度；回看已有结果走 `GET /api/result?result_id=`，不扣次（P0-2）。

### 4.2 状态机

```
unused ──(首次 POST /api/activate，7d 内)──▶ active ──(每次成功 deduct，used_count +1)──▶ active / used_count=3 → expired
  │                                            │
  └─(now >= delivered_at + 7d)──▶ expired      └─(now >= first_open_at + 72h)──▶ expired
```

注意：**`active` 状态没有任何指向 `delivered_at + 7d` 的转移边**（V1.2 修复 M3）。

---

## 5. 数据库表结构与字段说明（`migrations/0001_init.sql`）

> 所有时间为 Unix 秒整数（`Math.floor(Date.now() / 1000)`），由服务端生成。所有表只增不删（除 `tx_guard` 断言表在 batch 内清空）。

### 5.1 `apps`（多产品配置，唯一可信来源）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `app_id` | TEXT | PK | 如 `fruit_v1`；由服务端 CLI 创建，客户端不可信 |
| `app_slug` | TEXT | NOT NULL UNIQUE | `result_id` 前缀，如 `fruit`（小写字母/数字） |
| `display_name` | TEXT | NOT NULL | 可读名称 |
| `allowed_origins` | TEXT | NOT NULL | JSON 字符串数组，CORS 白名单（精确匹配 Origin） |
| `fruit_code_set` | TEXT | NOT NULL | JSON 字符串数组，该 app 合法 `fruit_code` 白名单 |
| `payload_schema_version` | INTEGER | NOT NULL | 当前结果结构版本（本测试为 `1`） |
| `status` | TEXT | `IN ('active','disabled')` | disabled 时所有接口拒绝 |
| `created_at` / `updated_at` | INTEGER | NOT NULL | 秒 |

### 5.2 `tokens`（凭证）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `token_hash` | TEXT | PK, `CHECK(length=64)` | `SHA-256(token明文)` 小写 hex；明文永不落库 |
| `app_id` | TEXT | NOT NULL | `REFERENCES apps(app_id)`；归属唯一来源 |
| `batch_id` | TEXT | NOT NULL | 生成批次号，便于库存管理 |
| `order_id` | TEXT | NULL | 小红书订单号（可为空，事后补录） |
| `created_at` | INTEGER | NOT NULL | 凭证生成时间，**不启动任何倒计时** |
| `delivered_at` | INTEGER | NULL | **实际发货时间**（7 天倒计时起点，首次写入后禁止覆盖） |
| `delivery_source` | TEXT | NULL | `platform_export` / `cli_order` / `cli_batch_confirmed` |
| `first_open_at` | INTEGER | NULL | 首次激活时间（服务端写，72 小时起点，永不重置） |
| `used_count` | INTEGER | NOT NULL DEFAULT 0 | `CHECK(used_count BETWEEN 0 AND 3)` |
| `status` | TEXT | NOT NULL DEFAULT `'unused'` | `CHECK(status IN ('unused','active','expired'))` |
| `updated_at` | INTEGER | NOT NULL | 秒 |

组合唯一：`UNIQUE (token_hash, app_id)`（作为子表组合外键的父键，P1-4）。
索引：`idx_tokens_app_status(app_id,status)`、`idx_tokens_batch(app_id,batch_id)`、`idx_tokens_delivered(delivered_at)`。

### 5.3 `answer_sessions`（服务端签发的独立答题会话，P0-2）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `session_id` | TEXT | PK, `CHECK(length>=22)` | 128-bit CSPRNG base64url，每次独立激活新建 |
| `token_hash` | TEXT | NOT NULL | 绑定凭证 |
| `app_id` | TEXT | NOT NULL | 绑定产品 |
| `activation_request_id` | TEXT | NOT NULL, `CHECK(length>=22)` | 前端生成的激活请求幂等键（128-bit CSPRNG），存 `sessionStorage` |
| `created_at` | INTEGER | NOT NULL | 签发时间 |
| `expires_at` | INTEGER | NOT NULL | 与所属凭证当前有效截止一致（激活后即 `first_open_at + 259200`） |
| `consumed_result_id` | TEXT | NULL | 消费标记；**仅作辅助，幂等以 `deduct_log` 为准** |

组合约束（P1-4 / P0-2）：
- `FOREIGN KEY (token_hash, app_id) REFERENCES tokens(token_hash, app_id)`：保证会话归属的凭证与产品一致。
- `UNIQUE (app_id, token_hash, activation_request_id)`：同一凭证下同一激活请求幂等返回原 `session_id`；不同 `activation_request_id` 必得不同 session。
- `UNIQUE (session_id, token_hash, app_id)`：作为 `results` / `deduct_log` 组合外键父键。
- `consumed_result_id` 不设数据库外键（避免 `answer_sessions` 与 `results` 循环依赖），应用层写入与读取时校验其归属。

索引：`idx_sessions_token(token_hash, consumed_result_id)`、`idx_sessions_activation(app_id, token_hash, activation_request_id)`。

### 5.4 `results`（结果独立存储，过期后仍可回看）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `result_id` | TEXT | PK, `CHECK(length>=22)` | `<app_slug>_<128-bit base64url>` |
| `token_hash` | TEXT | NOT NULL | 归属（组合外键见下） |
| `app_id` | TEXT | NOT NULL | 归属（组合外键见下） |
| `session_id` | TEXT | NOT NULL | 与 `deduct_log` 联合 1:1 |
| `fruit_code` | TEXT | NOT NULL | 应用层按 `apps.fruit_code_set` 校验（白名单按 app 动态，不放死 CHECK） |
| `schema_version` | INTEGER | NOT NULL | 结果 payload 结构版本 |
| `payload_json` | TEXT | NOT NULL | 规范化后的 JSON 字符串 |
| `payload_hash` | TEXT | NOT NULL, `CHECK(length=64)` | 规范化 JSON 的 SHA-256 |
| `created_at` | INTEGER | NOT NULL | 秒 |
| `UNIQUE (token_hash, session_id)` | — | — | 同会话最多一份结果 |

组合约束（P1-4）：
- `FOREIGN KEY (token_hash, app_id) REFERENCES tokens(token_hash, app_id)`。
- `FOREIGN KEY (session_id, token_hash, app_id) REFERENCES answer_sessions(session_id, token_hash, app_id)`。
- `UNIQUE (result_id, token_hash, session_id, app_id)`：作为 `deduct_log` 组合外键父键，保证结果与会话、凭证、产品严格 1:1 归属。
- `UNIQUE (token_hash, session_id)`：同一凭证下同一 session 最多一份结果（多人共享凭证时不同 session 各自独立结果）。

索引：`idx_results_app(app_id, created_at)`、`idx_results_token(token_hash)`。

### 5.5 `deduct_log`（扣次日志与幂等事实源）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `token_hash` | TEXT | NOT NULL | 联合主键 |
| `session_id` | TEXT | NOT NULL | 联合主键 |
| `result_id` | TEXT | NOT NULL | 与结果 1:1（组合外键见下） |
| `app_id` | TEXT | NOT NULL | 归属（组合外键见下） |
| `fruit_code` | TEXT | NOT NULL | 人格编码 |
| `payload_hash` | TEXT | NOT NULL | 幂等比对 |
| `count_after` | INTEGER | NOT NULL, `CHECK(count_after BETWEEN 1 AND 3)` | 扣次后的已用次数 |
| `created_at` | INTEGER | NOT NULL | 秒 |
| `PRIMARY KEY (token_hash, session_id)` | — | — | 防同会话并发重复扣次 |

组合约束（P1-4）：
- `FOREIGN KEY (token_hash, app_id) REFERENCES tokens(token_hash, app_id)`。
- `FOREIGN KEY (session_id, token_hash, app_id) REFERENCES answer_sessions(session_id, token_hash, app_id)`。
- `FOREIGN KEY (result_id, token_hash, session_id, app_id) REFERENCES results(result_id, token_hash, session_id, app_id)`：插 `deduct_log` 时 `results` 必须已存在且组合归属完全一致（P0-1）。
- `PRIMARY KEY (token_hash, session_id)`：同会话并发重发的幂等唯一键。

索引：`idx_deduct_app_time(app_id, created_at)`。

### 5.6 `tx_guard`（事务断言表，M2 核心）

```sql
CREATE TABLE IF NOT EXISTS tx_guard (
  id    INTEGER PRIMARY KEY CHECK (id = 1),
  guard INTEGER NOT NULL CHECK (guard = 1)   -- 断言失败时写入 0，触发 CHECK constraint failed
);
```

用途：在扣次 `batch()` 末尾以一条 INSERT 断言全部业务不变量；**任何不变量不成立 → SQLite 约束报错 → D1 回滚整批**。详见第 10 章。

### 5.7 `delivery_audit` 与 `config_audit`（审计）

| 表 | 关键字段 | 用途 |
|---|---|---|
| `delivery_audit` | `id, token_hash, app_id, order_id, old_delivered_at, new_delivered_at, source, operator, reason, created_at` | 记录每次发货时间标记/修正，禁止无痕改历史 |
| `config_audit` | `id, app_id, action, detail_json, operator, created_at` | 记录 `apps` 配置变更 |

### 5.8 完整建表 SQL

```sql
CREATE TABLE IF NOT EXISTS apps (
  app_id                 TEXT PRIMARY KEY CHECK (length(app_id) BETWEEN 2 AND 40),
  app_slug               TEXT NOT NULL UNIQUE CHECK (app_slug GLOB '[a-z0-9]*'),
  display_name           TEXT NOT NULL,
  allowed_origins        TEXT NOT NULL,
  fruit_code_set         TEXT NOT NULL,
  payload_schema_version INTEGER NOT NULL CHECK (payload_schema_version >= 1),
  status                 TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at             INTEGER NOT NULL,
  updated_at             INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tokens (
  token_hash      TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  app_id          TEXT NOT NULL REFERENCES apps(app_id),
  batch_id        TEXT NOT NULL,
  order_id        TEXT,
  created_at      INTEGER NOT NULL,
  delivered_at    INTEGER,
  delivery_source TEXT CHECK (delivery_source IN ('platform_export','cli_order','cli_batch_confirmed')),
  first_open_at   INTEGER,
  used_count      INTEGER NOT NULL DEFAULT 0 CHECK (used_count BETWEEN 0 AND 3),
  status          TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused','active','expired')),
  updated_at      INTEGER NOT NULL,
  UNIQUE (token_hash, app_id)
);
CREATE INDEX IF NOT EXISTS idx_tokens_app_status ON tokens (app_id, status);
CREATE INDEX IF NOT EXISTS idx_tokens_batch ON tokens (app_id, batch_id);
CREATE INDEX IF NOT EXISTS idx_tokens_delivered ON tokens (delivered_at);

-- P0-2 / P1-4：每次独立激活一条 session；activation_request_id 保证同浏览器重试幂等
-- consumed_result_id 不设外键，避免与 results 形成循环依赖；应用层校验其归属
CREATE TABLE IF NOT EXISTS answer_sessions (
  session_id             TEXT PRIMARY KEY CHECK (length(session_id) >= 22),
  token_hash             TEXT NOT NULL,
  app_id                 TEXT NOT NULL,
  activation_request_id  TEXT NOT NULL CHECK (length(activation_request_id) >= 22),
  created_at             INTEGER NOT NULL,
  expires_at             INTEGER NOT NULL,
  consumed_result_id     TEXT,
  FOREIGN KEY (token_hash, app_id) REFERENCES tokens(token_hash, app_id),
  UNIQUE (app_id, token_hash, activation_request_id),
  UNIQUE (session_id, token_hash, app_id)
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON answer_sessions (token_hash, consumed_result_id);
CREATE INDEX IF NOT EXISTS idx_sessions_activation ON answer_sessions (app_id, token_hash, activation_request_id);

CREATE TABLE IF NOT EXISTS results (
  result_id      TEXT PRIMARY KEY CHECK (length(result_id) >= 22),
  token_hash     TEXT NOT NULL,
  app_id         TEXT NOT NULL,
  session_id     TEXT NOT NULL,
  fruit_code     TEXT NOT NULL,
  schema_version INTEGER NOT NULL CHECK (schema_version >= 1),
  payload_json   TEXT NOT NULL,
  payload_hash   TEXT NOT NULL CHECK (length(payload_hash) = 64),
  created_at     INTEGER NOT NULL,
  FOREIGN KEY (token_hash, app_id) REFERENCES tokens(token_hash, app_id),
  FOREIGN KEY (session_id, token_hash, app_id)
    REFERENCES answer_sessions(session_id, token_hash, app_id),
  UNIQUE (token_hash, session_id),
  UNIQUE (result_id, token_hash, session_id, app_id)
);
CREATE INDEX IF NOT EXISTS idx_results_app ON results (app_id, created_at);
CREATE INDEX IF NOT EXISTS idx_results_token ON results (token_hash);

-- P0-1：组合外键要求 results 先于 deduct_log 插入
CREATE TABLE IF NOT EXISTS deduct_log (
  token_hash   TEXT NOT NULL,
  session_id   TEXT NOT NULL,
  result_id    TEXT NOT NULL,
  app_id       TEXT NOT NULL,
  fruit_code   TEXT NOT NULL,
  payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64),
  count_after  INTEGER NOT NULL CHECK (count_after BETWEEN 1 AND 3),
  created_at   INTEGER NOT NULL,
  PRIMARY KEY (token_hash, session_id),
  FOREIGN KEY (token_hash, app_id) REFERENCES tokens(token_hash, app_id),
  FOREIGN KEY (session_id, token_hash, app_id)
    REFERENCES answer_sessions(session_id, token_hash, app_id),
  FOREIGN KEY (result_id, token_hash, session_id, app_id)
    REFERENCES results(result_id, token_hash, session_id, app_id)
);
CREATE INDEX IF NOT EXISTS idx_deduct_app_time ON deduct_log (app_id, created_at);

CREATE TABLE IF NOT EXISTS tx_guard (
  id    INTEGER PRIMARY KEY CHECK (id = 1),
  guard INTEGER NOT NULL CHECK (guard = 1)
);

CREATE TABLE IF NOT EXISTS delivery_audit (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash       TEXT NOT NULL,
  app_id           TEXT NOT NULL,
  order_id         TEXT,
  old_delivered_at INTEGER,
  new_delivered_at INTEGER NOT NULL,
  source           TEXT NOT NULL,
  operator         TEXT NOT NULL,
  reason           TEXT,
  created_at       INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_delivery_audit_token ON delivery_audit (token_hash, created_at);

CREATE TABLE IF NOT EXISTS config_audit (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id      TEXT NOT NULL,
  action      TEXT NOT NULL,
  detail_json TEXT NOT NULL,
  operator    TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);
```

> 迁移后校验：`PRAGMA foreign_key_check;` 应返回空；外键 enforcement 状态按第 0 节 V-2 实测确认，应用层始终显式校验归属。

---

## 6. 完整的 API 接口契约

### 6.1 公共约定

- 仅 HTTPS；`Content-Type: application/json; charset=utf-8`；请求体上限 **8192 字节**（超出 `413 PAYLOAD_TOO_LARGE`）。
- 所有响应头：`Cache-Control: no-store`、`Referrer-Policy: no-referrer`、`X-Content-Type-Options: nosniff`、`Vary: Origin`、`X-Request-Id: <uuid>`。
- **CORS 与 Origin 归属双重校验（P1-1，详见第 12.2 节）**：
  - `OPTIONS` 预检不携带 Token/session：按 `Origin` 实时查 `apps` 表中 `status='active'` 且 `allowed_origins` 包含该 Origin 的**任意 app**，命中才返回 `Access-Control-Allow-Origin: <Origin>` 与 204；否则不返回 ACAO。
  - `POST` / `GET` 业务请求：先由 `t` / `session_id` / `result_id` 反查 `app_id`，**再校验当前 `Origin` 属于该 app 的 `allowed_origins`**，不属于则 `403 ORIGIN_NOT_ALLOWED`，不写库、不返回业务数据。
  - 某 Origin 被 app A 允许，**绝不代表**可访问 app B 的数据；CORS 不是身份认证，业务权限仍由归属校验决定。
- 错误统一格式（不返回 SQL、堆栈、内部异常）：
  ```json
  { "error": { "code": "XXX", "message": "固定文案", "request_id": "uuid" } }
  ```
- **所有携带 Token 的接口一律使用 POST + JSON body**，不再使用 URL Query String 传递 Token（M5）。

### 6.2 `POST /api/status`（只读查询状态，M5 由 GET 改 POST）

- 请求：`{ "t": "<token 明文>" }`
- 处理：
  1. 计算 `token_hash = SHA-256(t)`，查 `tokens` 与 `apps`（实时读，无缓存），校验 `Origin` 属于该 `app_id` 白名单（P1-1），并按 `computeTokenState()` 实时判定（第 7 章）。
  2. 只读，**不写库、不激活、不启动 72h**。
  3. 返回脱敏摘要，不返回 `token_hash`、不返回他人 `result_id`。
- 成功 `200`：
  ```json
  { "status": "unused", "used_count": 0, "remaining": 3,
    "delivered_at": 1767000000, "first_open_at": null,
    "expires_at": 1767600000, "has_active_session": false }
  ```
  其中 `expires_at`：`unused` 为 `delivered_at + 604800`；`active` 为 `first_open_at + 259200`；`expired` 为实际失效时刻。
- 失败：`400 INVALID_TOKEN` / `404 NOT_FOUND` / `403 APP_DISABLED` / `403 ORIGIN_NOT_ALLOWED` / `429 RATE_LIMITED`。
- `GET /api/status` → `405 METHOD_NOT_ALLOWED`，防止 URL 传递。

### 6.3 `POST /api/activate`（激活凭证 / 创建或幂等返回独立会话，P0-2）

- 请求：`{ "t": "<token 明文>", "activation_request_id": "<客户端生成的 128-bit 幂等键>" }`
  - **移除 V1.2 的 `force_new_session`**：每次独立激活（含「再测一次」）由前端生成新的 `activation_request_id`，必然创建新 `answer_session`；同一浏览器重试同一激活请求则复用同一 `activation_request_id`。
  - 前端在发起激活前用 `crypto.getRandomValues(16 bytes)` 生成 `activation_request_id`（base64url）并持久化在 `sessionStorage`；网络超时/重试沿用同一 ID；用户点「再测一次」或新标签页/新浏览器生成新 ID。
- 处理顺序：
  1. 校验 `t` 与 `activation_request_id` 格式；`token_hash = SHA-256(t)` → 查 `tokens`，**实时查 `apps` 行（无缓存，P1-2）**，`app_id` 一律取库内值；校验 `Origin` 属于该 app 白名单（P1-1）。
  2. 若 `apps.status !== 'active'` → `403 APP_DISABLED`；`Origin` 不属于该 app → `403 ORIGIN_NOT_ALLOWED`。
  3. `computeTokenState()`：
     - `delivered_at IS NULL` → `410 NOT_DELIVERED`；
     - `status='unused'` 且 `now >= delivered_at + 604800` → `410 EXPIRED`；
     - `status='active'` 且（`used_count >= 3` 或 `now >= first_open_at + 259200`）→ `410 EXPIRED`；
     - **已激活凭证不再检查 `delivered_at + 604800`**。
  4. **激活请求幂等检查（按 `activation_request_id`，不按未消费会话）**：
     ```sql
     SELECT session_id, expires_at, consumed_result_id
       FROM answer_sessions
      WHERE token_hash = ? AND app_id = ? AND activation_request_id = ?
     ```
     命中且 `expires_at > now` → 直接返回原 `session_id`（不新建、不写 `first_open_at`、不扣次）。若命中但已过期 → `409 SESSION_INVALID`（前端生成新 `activation_request_id` 重新激活）。
  5. 若 `status='unused'`，用单条条件原子更新抢占首次激活：
     ```sql
     UPDATE tokens
        SET first_open_at = ?, status = 'active', updated_at = ?
      WHERE token_hash = ? AND status = 'unused'
        AND delivered_at IS NOT NULL AND delivered_at + 604800 > ?
      RETURNING first_open_at, used_count
     ```
     若 `first()` 返回 `null`（并发下已被别人激活），重读 token；若已 `active` 且未过期则继续，**绝不重置 `first_open_at`**；若已失效返回 `410 EXPIRED`。
  6. 生成 `session_id = base64url(crypto.getRandomValues(16 bytes))`，`INSERT INTO answer_sessions (session_id, token_hash, app_id, activation_request_id, created_at, expires_at)`，`expires_at = first_open_at + 259200`。
     - 若触发 `UNIQUE (app_id, token_hash, activation_request_id)` 冲突（同一 `activation_request_id` 并发激活）：重查步骤 4，返回原 `session_id`，不重复创建；
     - 不同 `activation_request_id`（A、B 两人同时激活）各自插入独立行，互不冲突。
- 成功 `200`：
  ```json
  { "status": "active", "used_count": 0, "remaining": 3,
    "expires_at": 1767599999, "session_id": "9xK...", "session_expires_at": 1767599999 }
  ```
- 失败：`400 INVALID_TOKEN` / `400 INVALID_PARAMS` / `403 APP_DISABLED` / `403 ORIGIN_NOT_ALLOWED` / `409 SESSION_INVALID` / `410 NOT_DELIVERED` / `410 EXPIRED` / `429 RATE_LIMITED`。
- `GET /api/activate` → `405 METHOD_NOT_ALLOWED`。

### 6.4 `POST /api/deduct`（提交结果、扣次、保存结果）

- 请求：
  ```json
  { "session_id": "<服务端签发>", "fruit_code": "durian", "payload_json": { ... } }
  ```
  不需要传 `t` 或 `app_id`；若额外传 `app_id` 且与库内不符 → `403 APP_MISMATCH`。
- 执行顺序：**严格按第 9、10 章（归属与 Origin 校验 → 幂等优先于会话过期与额度检查 → 顺序修正后的单次 `batch()`）**。
- 成功 `200`：
  ```json
  { "result_id": "fruit_9xK...", "used_count": 1, "remaining": 2,
    "expires_at": 1767599999, "recovered": false }
  ```
  命中幂等分支时 `recovered: true`。
- 失败：`400 INVALID_PARAMS` / `400 SCHEMA_VERSION_MISMATCH` / `400 FRUIT_CODE_MISMATCH` / `403 APP_MISMATCH` / `403 APP_DISABLED` / `403 ORIGIN_NOT_ALLOWED` / `409 SESSION_INVALID` / `409 NOT_ACTIVATED` / `409 PAYLOAD_CONFLICT` / `409 QUOTA_EXHAUSTED` / `409 EXPIRED` / `429 RATE_LIMITED`。

### 6.5 `GET /api/result?result_id=<id>`（结果回看）

- 参数：`result_id`；可选 `app_id`（传入必须与库中 `results.app_id` 一致，否则 `403 APP_MISMATCH`）。
- 处理：按 `result_id` 查 `results`，实时读 `apps`，校验 `result_id` 前缀 `<app_slug>_` 与 `apps.app_slug`、`results.app_id` 三者一致，并校验 `Origin` 属于该 app 白名单（P1-1）；**不检查 token 是否过期**；不返回 `token_hash`、`session_id`。
- 成功 `200`：
  ```json
  { "result_id": "fruit_9xK...", "app_id": "fruit_v1", "fruit_code": "durian",
    "schema_version": 1, "payload_json": { ... }, "created_at": 1767000000 }
  ```
- 失败：`400 INVALID_PARAMS` / `403 APP_MISMATCH` / `403 APP_DISABLED` / `403 ORIGIN_NOT_ALLOWED` / `404 NOT_FOUND`。

### 6.6 Cron（每天一次，仅同步 `status` 列）

见第 14 章；已在第 7 章规则下彻底移除对已激活凭证的 7 天误判。

---

## 7. Token 激活与有效期规则（M3 核心修复）

### 7.1 统一状态判定函数（所有接口唯一口径）

常量：`SEVEN_DAYS = 604800`、`SEVENTY_TWO_HOURS = 259200`、`now = Math.floor(Date.now() / 1000)`。

```ts
type TokenState = 'not_delivered' | 'unused' | 'active' | 'expired';

function computeTokenState(token: TokenRow, now: number): {
  state: TokenState;
  expiresAt: number | null;
} {
  if (token.delivered_at === null) return { state: 'not_delivered', expiresAt: null };

  // 未激活：只受 delivered_at + 7d 约束
  if (token.status === 'unused') {
    const deadline = token.delivered_at + SEVEN_DAYS;
    return now >= deadline
      ? { state: 'expired', expiresAt: deadline }
      : { state: 'unused', expiresAt: deadline };
  }

  // 已激活：只看 first_open_at + 72h 与 3 次额度，绝不叠加 delivered_at + 7d
  if (token.status === 'active') {
    if (token.first_open_at === null) return { state: 'expired', expiresAt: now };
    if (token.used_count >= 3) return { state: 'expired', expiresAt: now };
    const deadline = token.first_open_at + SEVENTY_TWO_HOURS;
    return now >= deadline
      ? { state: 'expired', expiresAt: deadline }
      : { state: 'active', expiresAt: deadline };
  }

  return { state: 'expired', expiresAt: null };
}
```

| 凭证状态 | 有效期判断 | 边界 |
|---|---|---|
| 未发货（`delivered_at IS NULL`） | 不过期、不可激活；`created_at` 不启动倒计时 | — |
| 未激活（`unused`） | `now < delivered_at + 604800` 可激活；`now >= ...` 作废 | **`>=` 即失效** |
| 已激活（`active`） | `used_count < 3` 且 `now < first_open_at + 259200` 可用 | **`>=` 即失效** |
| 次数用尽（`used_count >= 3`） | 立即失效 | 与 72h 谁先到按谁 |
| `status='expired'` | 禁止激活与扣次；`results` 仍可凭 `result_id` 回看 | — |

### 7.2 各接口一致性核对表

| 接口 | 是否引用 `delivered_at + 604800` | 是否引用 `first_open_at + 259200` | 说明 |
|---|---|---|---|
| `POST /api/status` | 仅 `state=unused` 分支 | 仅 `state=active` 分支 | 只读，不写库 |
| `POST /api/activate` | 仅首次把 `unused` 改 `active` 的前置条件 | 已激活时判过期、算 `expires_at` | 重复激活不重置 `first_open_at` |
| `POST /api/deduct` | **否**（完全不引用） | 是，且 `used_count < 3` | V1.1 第 209/247 行的 7 天条件已删除 |
| Cron | 仅 `status='unused'` 分支 | 仅 `status='active'` 分支 | 见第 14 章 SQL |

### 7.3 发货时间记录规则（M4）

- `delivered_at` 必须代表**该条凭证实际发货给订单的时刻**，精确到秒，绝不使用 `created_at`、导入时间或上架时间代替。
- 三种写入来源与优先级：
  1. `platform_export`：自动发货平台导出「订单号 ↔ 卡密 ↔ 发货时间」→ `tokens:import-delivery --file <csv>` 逐条写入（优先方案）。若平台后续提供带签名的发货回调，可在 V1.3 评估接入，本版不实现。
  2. `cli_order`：无法自动获取时，每卖出一单执行 `pbpaste | npm run cli -- tokens:mark-delivered --stdin --order-id <ID> --at <ISO>`（明文从 stdin 读取，禁止进入命令行参数，见第 15.1 节）逐条标记。
  3. `cli_batch_confirmed`：**仅当确证整批在同一时刻发货**时，才允许 `tokens:mark-delivered --batch <ID> --at <ISO> --confirm-simultaneous`；缺省拒绝执行。
- 防重复与防篡改：
  - 条件更新 `WHERE token_hash = ? AND delivered_at IS NULL`；`meta.changes === 0` 时返回 `ALREADY_DELIVERED`，不覆盖原值。
  - 时间合法性校验：`created_at <= at <= now`（UTC 秒），超出范围拒绝。
  - 修改已有 `delivered_at` 必须显式 `--reason` 且写入 `delivery_audit`（含旧值、新值、来源、操作者、原因），默认禁止。
  - 每次标记（含首次）均写 `delivery_audit`；日志只输出 `token_hash` 前 8 位与订单号，不输出明文 URL。

### 7.4 关键边界测试案例

| 案例 | 发货日 t0 | 操作 | 期望 |
|---|---|---|---|
| 第 6 天激活并跨过第 7 天 | `t0` | `t0+518400`（6d）激活，`t0+691200`（8d，激活后 48h）提交 | `active`，可正常扣次（V1.1 会误判 `EXPIRED`） |
| 激活后满 72h | `t0` | `t0+518400` 激活，`t0+777600`（激活后 72h）提交 | `409 EXPIRED` |
| 未激活满 7d | `t0` | `t0+604799` 激活 → 成功；`t0+604800` 激活 → `410 EXPIRED` | 边界严格 `>=` |
| 预生成未发货超 7d | `created_at=t0-10d` | `delivered_at=NULL`，`POST /api/status` | `not_delivered`，不过期 |
| 3 次用尽 | 任意 | 第 3 次扣次成功后立即再提交 | `409 QUOTA_EXHAUSTED` / `EXPIRED`，禁止继续扣次 |

---

## 8. session 管理机制

| 项 | V1.3 规定（P0-2 修订） |
|---|---|
| 生成 | 服务端 `base64url(crypto.getRandomValues(new Uint8Array(16)))`，128-bit 熵；禁止客户端自造 |
| 绑定 | `answer_sessions` 记录 `session_id`、`token_hash`、`app_id`、`activation_request_id`、`created_at`、`expires_at`、`consumed_result_id`；组合外键保证归属 |
| 有效期 | `expires_at = first_open_at + 259200`（与所属凭证 72h 截止一致）；过期后不可用于新提交，**但已有成功扣次记录仍可幂等恢复原 `result_id`**（第 9 章） |
| 前端存储 | `sessionStorage` 存 `activation_request_id` 与 `session_id`（同源标签页生命周期）；刷新页面可恢复，关闭标签页清除；新标签页/新浏览器独立生成新 `activation_request_id` |
| 传输 | 激活时 POST body 传 `t` + `activation_request_id`；后续仅 `POST /api/deduct` body 携带 `session_id`；**绝不再传原始 token** |
| 独立与幂等 | **每次独立激活必建独立 session**；同一 `activation_request_id` 重试（网络超时/重复请求）返回原 `session_id`；不同 `activation_request_id`（A、B 或「再测一次」）必得不同 `session_id`；`UNIQUE (app_id, token_hash, activation_request_id)` 保证并发下同 ID 不重复创建 |
| 共享额度 | 不同 session 的答题内容、提交记录、结果完全独立；所有 session 共享同一 `tokens.used_count`（≤3），由 `batch()` 条件更新 + `tx_guard` 在数据库层强制 |
| 校验 | 按 `session_id` 查表 → 核 `token_hash`/`app_id` 归属与 `Origin` → 幂等检查优先 → 再验 `expires_at` 与凭证状态 |
| 缓存丢失 | 用户清空 `sessionStorage` 后无法自动恢复 `session_id`；已生成结果仍可凭用户保存的 `result_id` 回看 |

---

## 9. 幂等与重复请求处理（M1 核心修复）

### 9.1 设计原则

**以 `deduct_log` 中的历史成功扣次记录为幂等事实源**，而不是 `answer_sessions.consumed_result_id`；归属校验先于一切，有效期与额度检查晚于幂等恢复。

### 9.2 明确执行顺序（`POST /api/deduct`）

```ts
// ── 步骤 0：基础校验 ─────────────────────────────────────────
// 请求体 Zod 校验（session_id 格式、fruit_code 非空字符串、payload_json 对象）
// 若 body.app_id 存在，暂存以便步骤 1 核对

// ── 步骤 1：验证 session 归属（不判断过期、不判断消费标记） ──
const session = await env.DB.prepare(
  `SELECT s.session_id, s.token_hash, s.app_id, s.expires_at, s.consumed_result_id,
          a.status AS app_status, a.app_slug, a.fruit_code_set, a.payload_schema_version
     FROM answer_sessions s
     JOIN apps a ON a.app_id = s.app_id
    WHERE s.session_id = ?`
).bind(body.session_id).first<SessionJoinRow>();
if (!session) return err(409, 'SESSION_INVALID');
if (session.app_status !== 'active') return err(403, 'APP_DISABLED');
if (body.app_id !== undefined && body.app_id !== session.app_id) {
  return err(403, 'APP_MISMATCH');
}
const token = await env.DB.prepare(
  `SELECT token_hash, app_id, status, delivered_at, first_open_at, used_count
     FROM tokens WHERE token_hash = ? AND app_id = ?`
).bind(session.token_hash, session.app_id).first<TokenRow>();
if (!token) return err(403, 'APP_MISMATCH');          // 归属断裂，绝不泄露数据

// ── 步骤 2：查询该 session 的历史成功扣次记录 ───────────────
const prior = await env.DB.prepare(
  `SELECT d.result_id, d.payload_hash, d.fruit_code, d.count_after, r.created_at
     FROM deduct_log d
     JOIN results r ON r.result_id = d.result_id
    WHERE d.token_hash = ? AND d.session_id = ? AND d.app_id = ?`
).bind(session.token_hash, session.session_id, session.app_id).first<PriorRow>();

// ── 步骤 3：命中历史记录 → 直接幂等返回，不再检查会话有效期与额度 ──
if (prior) {
  // 先按当前请求计算 payload_hash（需能合法解析 payload_json；若非法格式仍报 400）
  const { payloadHash, fruitCode, schemaVersion } = await validateAndHash(
    body.payload_json, body.fruit_code, session
  );
  if (prior.payload_hash !== payloadHash ||
      prior.fruit_code !== fruitCode ||
      schemaVersion !== session.payload_schema_version) {
    return err(409, 'PAYLOAD_CONFLICT');
  }
  return json({
    result_id: prior.result_id,
    used_count: prior.count_after,
    remaining: 3 - prior.count_after,
    expires_at: token.first_open_at !== null
      ? token.first_open_at + SEVENTY_TWO_HOURS : null,
    recovered: true,
  });
}
// 异常保护：deduct_log 有记录但 results 缺失（理论不可达，同事务写入）
const orphan = await env.DB.prepare(
  `SELECT 1 FROM deduct_log WHERE token_hash = ? AND session_id = ?`
).bind(session.token_hash, session.session_id).first();
if (orphan) {
  logAnomaly('ORPHAN_DEDUCT_LOG', session.app_id, session.session_id);
  return err(500, 'INTERNAL_ERROR');                  // 绝不重复扣次
}

// ── 步骤 4：无历史记录，才检查会话有效期与凭证状态 ──────────
if (session.expires_at <= now || session.consumed_result_id !== null) {
  return err(409, 'SESSION_INVALID');
}
const state = computeTokenState(token, now);
if (state.state === 'expired') return err(409, 'EXPIRED');
if (state.state !== 'active' || token.first_open_at === null) {
  return err(409, 'NOT_ACTIVATED');
}
if (token.used_count >= 3) return err(409, 'QUOTA_EXHAUSTED');

// ── 步骤 5：校验 payload / fruit_code / schema_version，计算 payload_hash ──
const validated = await validateAndHash(body.payload_json, body.fruit_code, session);

// ── 步骤 6：执行单次 batch() 原子事务（第 10 章） ────────────
```

### 9.3 为什么这样修复

V1.1 在步骤 4 先判 `session.consumed_result_id !== null || session.expires_at <= now` 并返回 `SESSION_INVALID`，导致「后端已提交但响应丢包」重试时无法取回第一次的 `result_id`。V1.2 将 `deduct_log` 查询提到有效期判断之前，即使会话已标记消费或已到期，只要归属成立且 `payload_hash` 一致，原样返回原 `result_id`；内容不一致则返回 `PAYLOAD_CONFLICT`。同时 `consumed_result_id` 降级为辅助标记，不再作为幂等事实源。

### 9.4 网络中断恢复链路

前端在 `sessionStorage` 持久化 `session_id` 与最终 `payload_json`；断网后原样重发命中步骤 3，返回第一次 `result_id`。若重发时不同（例如用户改了答案）→ `PAYLOAD_CONFLICT`，前端提示按原结果回看或重新激活新会话。

---

## 10. D1 扣次与结果保存事务设计（M2 核心修复）

### 10.1 V1.1 为什么不可靠

V1.1 在 `batch()` 内用 `WHERE changes() > 0` 守卫三条 INSERT/UPDATE，并在 `batch()` 结束后用 TypeScript 检查 `meta.changes` 是否为 `1,1,1,1`。问题：

1. 官方文档明确：`UPDATE` 匹配 0 行不会报错、不会让 `batch()` 回滚；`INSERT ... SELECT ... WHERE 0` 同样写入 0 行也不报错。
2. 第 4 条 `UPDATE answer_sessions` 若只影响 0 行，`batch()` 仍正常提交，前 3 条已经落库；事后 TS 检查无法撤销已提交数据。
3. 依赖 `changes()` 在 batch 多语句间的跨语句行为，官方文档未对此作出明确承诺，属于隐性假设。

### 10.2 V1.2 引入、V1.3 保留的方案：单 `batch()` + 末尾 `tx_guard` 断言

**核心思想**：把「每个关键步骤必须成立的业务不变量」写成 `batch()` 的**最后一条 SQL**——用 `INSERT INTO tx_guard (guard) SELECT CASE WHEN <全部不变量> THEN 1 ELSE 0 END`。任何不变量不成立就尝试插入 `guard = 0`，直接违反 `CHECK (guard = 1)`；根据 Cloudflare 官方 `batch()` 语义「If a statement fails ... none of the changes in the batch take effect」，D1 自动回滚整批，**不依赖 batch 结束后的 TypeScript 检查**。

### 10.3 完整事务 SQL / TS（P0-1 修正执行顺序）

**依赖顺序（满足全部立即检查外键）**：
`apps` → `tokens` → `answer_sessions` → **`results`** → **`deduct_log`**。
因此必须先插 `results`，再插引用 `results` 的 `deduct_log`；`answer_sessions.consumed_result_id` 不设外键，避免循环依赖（见第 5.3、5.8 节）。

```ts
const resultId = `${session.app_slug}_${base64url(crypto.getRandomValues(new Uint8Array(16)))}`;
const expectedCountAfter = token.used_count + 1;

try {
  await env.DB.batch([
    // ⓪ 清空断言表（仅单行；失败回滚也一并回滚）
    env.DB.prepare(`DELETE FROM tx_guard WHERE id = 1`),

    // ① 条件扣次（原子抢占额度；只认 72h 与 3 次，不引用 delivered_at + 7d）
    env.DB.prepare(
      `UPDATE tokens
          SET used_count = used_count + 1,
              status = CASE WHEN used_count + 1 >= 3 THEN 'expired' ELSE 'active' END,
              updated_at = ?
        WHERE token_hash = ? AND app_id = ? AND status = 'active'
          AND used_count < 3 AND first_open_at IS NOT NULL
          AND first_open_at + 259200 > ?`
    ).bind(now, session.token_hash, session.app_id, now),

    // ② 先插 results（P0-1）：要求 ① 已把 used_count 推到预期值且会话未消费
    //    组合外键 (token_hash,app_id) 与 (session_id,token_hash,app_id) 在此校验
    env.DB.prepare(
      `INSERT INTO results
         (result_id, token_hash, app_id, session_id, fruit_code, schema_version,
          payload_json, payload_hash, created_at)
       SELECT ?, t.token_hash, t.app_id, s.session_id, ?, ?, ?, ?, ?
         FROM tokens t
         JOIN answer_sessions s
           ON s.session_id = ? AND s.token_hash = t.token_hash AND s.app_id = t.app_id
        WHERE t.token_hash = ? AND t.app_id = ?
          AND t.used_count = ? AND s.consumed_result_id IS NULL`
    ).bind(resultId, validated.fruitCode, validated.schemaVersion,
           validated.canonicalJson, validated.payloadHash, now,
           session.session_id, session.token_hash, session.app_id, expectedCountAfter),

    // ③ 后插 deduct_log（P0-1）：此时 results 已存在，组合外键
    //    (result_id, token_hash, session_id, app_id) 必然满足；主键防同会话并发重发
    env.DB.prepare(
      `INSERT INTO deduct_log
         (token_hash, session_id, result_id, app_id, fruit_code, payload_hash, count_after, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(session.token_hash, session.session_id, resultId, session.app_id,
           validated.fruitCode, validated.payloadHash, expectedCountAfter, now),

    // ④ 标记会话已消费
    env.DB.prepare(
      `UPDATE answer_sessions
          SET consumed_result_id = ?
        WHERE session_id = ? AND token_hash = ? AND app_id = ?
          AND consumed_result_id IS NULL`
    ).bind(resultId, session.session_id, session.token_hash, session.app_id),

    // ⑤ 事务断言：四步全部成立才写入 guard=1；任一不成立写入 guard=0 → CHECK 失败 → 整批回滚
    env.DB.prepare(
      `INSERT INTO tx_guard (id, guard)
       SELECT 1, CASE WHEN
             (SELECT used_count FROM tokens WHERE token_hash = ? AND app_id = ?) = ?
         AND EXISTS (SELECT 1 FROM results
                      WHERE result_id = ? AND token_hash = ? AND session_id = ?
                        AND payload_hash = ? AND schema_version = ?)
         AND EXISTS (SELECT 1 FROM deduct_log
                      WHERE token_hash = ? AND session_id = ? AND result_id = ?
                        AND count_after = ? AND payload_hash = ?)
         AND EXISTS (SELECT 1 FROM answer_sessions
                      WHERE session_id = ? AND token_hash = ? AND app_id = ?
                        AND consumed_result_id = ?)
       THEN 1 ELSE 0 END`
    ).bind(
      session.token_hash, session.app_id, expectedCountAfter,
      resultId, session.token_hash, session.session_id,
      validated.payloadHash, validated.schemaVersion,
      session.token_hash, session.session_id, resultId,
      expectedCountAfter, validated.payloadHash,
      session.session_id, session.token_hash, session.app_id, resultId
    ),
  ]);
} catch (e) {
  // P0-1：严禁把所有约束错误笼统当作并发冲突，必须精确分类
  const kind = classifyDbError(e);
  if (kind === 'IDEMPOTENT_UNIQUE') {
    // 同 session 并发重发：results UNIQUE(token_hash,session_id) 或 deduct_log 主键冲突
    const winner = await env.DB.prepare(
      `SELECT result_id, payload_hash FROM deduct_log
        WHERE token_hash = ? AND session_id = ? AND app_id = ?`
    ).bind(session.token_hash, session.session_id, session.app_id).first<DeductLogRow>();
    if (winner) {
      if (winner.payload_hash === validated.payloadHash) {
        return json({ result_id: winner.result_id, recovered: true });
      }
      return err(409, 'PAYLOAD_CONFLICT');
    }
    logError('UNIQUE_WITHOUT_DEDUCT_LOG', e, { app_id: session.app_id, request_id });
    return err(500, 'INTERNAL_ERROR');
  }

  if (kind === 'GUARD_ASSERTION') {
    // tx_guard 断言失败：某一步 0 行或并发下额度被抢走；整批已回滚
    const winner = await env.DB.prepare(
      `SELECT result_id, payload_hash FROM deduct_log
        WHERE token_hash = ? AND session_id = ? AND app_id = ?`
    ).bind(session.token_hash, session.session_id, session.app_id).first<DeductLogRow>();
    if (winner) {
      return winner.payload_hash === validated.payloadHash
        ? json({ result_id: winner.result_id, recovered: true })
        : err(409, 'PAYLOAD_CONFLICT');
    }
    const latest = await env.DB.prepare(
      `SELECT used_count, status, first_open_at FROM tokens WHERE token_hash = ? AND app_id = ?`
    ).bind(session.token_hash, session.app_id).first<TokenRow>();
    if (!latest || latest.used_count >= 3 ||
        (latest.first_open_at !== null && latest.first_open_at + SEVENTY_TWO_HOURS <= now)) {
      return err(409, 'QUOTA_EXHAUSTED');
    }
    return err(409, 'CONCURRENT_CONFLICT');
  }

  if (kind === 'FOREIGN_KEY') {
    // 不应发生：SQL 顺序或跨 app 归属错误。绝不重试、绝不吞掉、绝不返回业务成功
    logError('DEDUCT_FOREIGN_KEY_ERROR', e, { app_id: session.app_id, request_id }, 'critical');
    return err(500, 'INTERNAL_ERROR');
  }

  if (kind === 'RESULT_ID_COLLISION') {
    // 128-bit 随机碰撞（几乎不可能）：整批已回滚，可换新 result_id 重试一次
    logError('RESULT_ID_COLLISION', e, { app_id: session.app_id, request_id });
    return err(409, 'CONCURRENT_CONFLICT');
  }

  logError('DEDUCT_BATCH_FAILED', e, { app_id: session.app_id, request_id });
  return err(500, 'INTERNAL_ERROR');                  // 不泄漏数据库错误详情
}

return json({
  result_id: resultId,
  used_count: expectedCountAfter,
  remaining: 3 - expectedCountAfter,
  expires_at: token.first_open_at! + SEVENTY_TWO_HOURS,
  recovered: false,
});
```

**`classifyDbError()` 分类规则（P0-1 要求 6）**：

| 类别 | 匹配 SQLite/D1 错误文本（实施时按 T30 实测校准） | 业务含义 | 处理 |
|---|---|---|---|
| `IDEMPOTENT_UNIQUE` | `UNIQUE constraint failed: deduct_log.token_hash, deduct_log.session_id` 或 `results.token_hash, results.session_id` | 同会话并发重发命中幂等唯一键 | 查 `deduct_log`：同 hash 返回原 `result_id`、异 hash `409 PAYLOAD_CONFLICT`；查不到则 `500` + 告警 |
| `GUARD_ASSERTION` | `CHECK constraint failed: tx_guard.guard`（或 `CHECK constraint failed: guard`） | 业务不变量不成立 / 并发抢额度 / 某步 0 行 | 查 `deduct_log` 与 `tokens` 最新状态，返回幂等结果或 `409 QUOTA_EXHAUSTED` / `409 EXPIRED` / `409 CONCURRENT_CONFLICT` |
| `FOREIGN_KEY` | `FOREIGN KEY constraint failed` | SQL 顺序或组合归属错误（正常流程不应发生） | `500 INTERNAL_ERROR` + `critical` 告警；不重试、不吞掉 |
| `RESULT_ID_COLLISION` | `UNIQUE constraint failed: results.result_id` | 128-bit 主键碰撞 | `409 CONCURRENT_CONFLICT` + 告警，前端可重试 |
| `OTHER` | 其余任何异常 | 未知数据库/网络异常 | `500 INTERNAL_ERROR` + 告警，不做业务猜测 |

> 说明：D1 batch 抛错时整批已回滚，catch 中的 SELECT 只用于读取**已提交的历史状态**，绝不能假设本次事务的任何写入生效。

### 10.4 一致性语义说明（P0-1 新顺序）

| 场景 | 发生位置 | 由谁保证回滚 | 结果 |
|---|---|---|---|
| 正常扣次 | ① 扣次 → ② `results` → ③ `deduct_log` → ④ 消费 session → ⑤ `guard=1` | 无需回滚 | 五步全部写入；外键顺序成立；返回 `result_id` |
| 最后 1 次额度被并发抢走 | ① 匹配 0 行 → ② SELECT 0 行 → ③ 照常尝试插入（此时 `results` 不存在） | ⑤ 断言失败写 `guard=0`，或 ③ 组合外键失败 → D1 回滚整批 | 无半成功数据；按 `classifyDbError` 返回 `409 QUOTA_EXHAUSTED` / `CONCURRENT_CONFLICT` |
| 同 `session_id` 并发重发 | ② `UNIQUE(token_hash, session_id)` 冲突 | UNIQUE 约束失败 → D1 回滚整批 | `IDEMPOTENT_UNIQUE` → 查 `deduct_log` 命中幂等或 `PAYLOAD_CONFLICT` |
| 第 ④ 条 `UPDATE` 影响 0 行 | ④ 条件不满足 → ⑤ `consumed_result_id = ?` 不成立 | `tx_guard` CHECK 约束失败 → D1 回滚整批 | ①②③ 全部回滚，绝不留下「扣了次却没消费会话」 |
| ② `results` 插入失败 | ② 约束/校验失败 | 约束失败 → D1 回滚整批 | ① 扣次回滚；③ 不会执行（无 `results` 可引用） |
| ③ `deduct_log` 插入失败 | ③ 主键或外键失败 | 约束失败 → D1 回滚整批 | ①② 全部回滚，不产生「已扣次、有结果、无日志」的部分成功 |

> 并发下的「最后一次」：SQLite 写串行化 + `WHERE used_count < 3` 条件更新保证只有一个请求能把 `used_count` 推到 3；另一个的 ⑤ 断言必失败并整批回滚。先到先得，不超扣。

### 10.5 故障注入测试设计（P0-1 保留并完善 T17）

**通用断言快照**：每组测试前记录 `tokens(status, used_count)`、`results` 行数、`deduct_log` 行数、`answer_sessions.consumed_result_id`、`tx_guard` 行数；失败场景要求**所有表与快照完全一致**（除 `updated_at` 不因回滚改变）。注入夹具仅在测试 DB 使用，生产不存在。

| 测试 | 注入方式 | 预期 |
|---|---|---|
| **T17**（保留完善）第 ④ 条 SQL 失败 / 0 行 | 预置触发器使第 ④ 条 `UPDATE` 抛错，或设置 `consumed_result_id` 为占位值使其匹配 0 行 | ⑤ 断言失败写 `guard=0` → `CHECK constraint failed` → D1 回滚 ①②③④；四类快照完全不变；分类为 `GUARD_ASSERTION`，非 2xx 且不泄漏 SQL 错误 |
| **T24** 正常扣次一次 | 无注入，正常提交 | `200` 返回 `result_id`；`tokens.used_count=1`；`results` 1 行、`deduct_log` 1 行、`answer_sessions.consumed_result_id=result_id`、`tx_guard` 1 行 `guard=1`；组合外键全部满足 |
| **T25** 中间 SQL 失败整批回滚 | 注入第 ④ 条失败（同 T17）并额外检查第 ① 条 `UPDATE` 已执行后确实被撤销 | 快照完全不变；无「扣次成功但结果未保存」或「结果保存但额度未扣」 |
| **T26** `results` 插入失败 | 在测试 DB 注入使第 ② 条 `INSERT` 违反约束（如临时 CHECK/唯一键夹具），或去掉 JOIN 条件使其 0 行 | ①② 回滚、③ 不执行；`tokens.used_count` 不变、`deduct_log` 无新增；`classifyDbError` 正确分类（约束失败 → `GUARD_ASSERTION` 或 `500`，不得误判为幂等） |
| **T27** `deduct_log` 插入失败 | 注入第 ③ 条主键/组合外键冲突夹具 | ①② 全部回滚；无 `results` 残留、无扣次；不产生部分成功 |
| **T28** `tx_guard` 断言失败 | 注入第 ⑤ 条断言条件不成立（如并发抢额度夹具，或使 ② 的 `t.used_count = ?` 不匹配） | 写 `guard=0` → `CHECK constraint failed` → 整批回滚；快照不变；分类为 `GUARD_ASSERTION` |
| **T29** 并发不突破 3 次上限 | `used_count=2` 时并发 4 个不同 `activation_request_id` 的 session 同时提交 | 仅 1 个成功（`used_count=3`），其余 `409 QUOTA_EXHAUSTED`；`results` 与 `deduct_log` 只各增 1 行 |
| **T30** 错误分类校准 | 分别注入幂等唯一键冲突、`tx_guard` CHECK 失败、`FOREIGN KEY` 失败、其他 `D1_ERROR` | 分别归类为 `IDEMPOTENT_UNIQUE` / `GUARD_ASSERTION` / `FOREIGN_KEY` / `OTHER`；`FOREIGN_KEY` 必返回 `500` + `critical` 告警，绝不当作并发冲突吞掉；同时校准 `classifyDbError()` 正则与 D1 实际错误文本 |

**本地与 staging 双环境要求**：T17、T24–T30 均须在 Miniflare 本地 D1 与 staging 真实 D1 各跑一遍（V-1）。

**若实测不成立（V-1）的处理**：立即停止上线，改用 SQLite-backed Durable Object 的 `transactionSync()` 承载该凭证的扣次事务（官方在「Conditional atomic updates」文档中给出的替代路径），或改为单条原子 SQL + 外键守卫；绝不回到 V1.1 的事后 `meta.changes` 检查。

---

## 11. `result_id` 结果回看机制

- `result_id = <app_slug>_<base64url(16 bytes CSPRNG)>`，128-bit 熵不可枚举。
- `results` 表与 `tokens.status` 无级联关系：Cron 只改 `tokens.status = 'expired'`，**不删任何 `results` / `deduct_log` / `answer_sessions`**。
- `GET /api/result?result_id=` 三重归属校验：`result_id` 前缀 ↔ `apps.app_slug` ↔ `results.app_id`；不匹配返回 `403 APP_MISMATCH` 或 `404 NOT_FOUND`，不泄露存在性。
- 响应带 `Cache-Control: no-store`，禁止公共缓存；前端按纯文本渲染，禁止 `dangerouslySetInnerHTML`。
- 运营统计只用 `tokens` / `deduct_log` 的发货、激活、扣次、过期数据；**不统计人格分布**（客户端上报结果不可信）。

---

## 12. 多 `app_id` 隔离机制（M6）

### 12.1 谁创建、怎么管理

- `apps` 表是唯一可信配置来源，由后端维护者通过本地受控 CLI 创建与变更，**不开放公网管理接口**：
  ```bash
  npm run cli -- apps:create --app-id fruit_v1 --slug fruit --name "水果人格测试" \
    --origins "https://fruit.example.cn" --fruit-codes @fruit_codes.json --schema-version 1
  npm run cli -- apps:origins --app-id fruit_v1 --add "https://m.fruit.example.cn"
  npm run cli -- apps:disable --app-id fruit_v1
  ```
- `apps.allowed_origins` 仅允许 `https://` 精确 Origin（可含端口），不接受 `*`。
- 每次变更写 `config_audit`（操作者、时间、变更前后摘要）。
- **取消 `apps` 配置缓存（P1-2）**：每个关键业务请求（`POST /api/status`、`POST /api/activate`、`POST /api/deduct`、`GET /api/result` 及 `OPTIONS` 预检）均实时读取 `apps` 行（D1 主键读，本业务体量下成本可忽略）；`apps:disable` 执行后 **0 秒生效**，禁用状态绝不延迟 30 秒。若未来确有性能压力，最多只能缓存 `display_name` 等非安全关键字段；`status`、`allowed_origins`、`fruit_code_set`、`payload_schema_version` 一律实时读。

### 12.2 合法调用与防伪造

| 风险 | V1.3 机制 |
|---|---|
| 客户端伪造 `app_id` 访问他人数据 | 不信任客户端 `app_id`：activate 从 `token_hash` 反查 `tokens.app_id`；deduct 从 `session_id` 反查 `answer_sessions.app_id`；result 从 `result_id` 反查 `results.app_id`。若请求额外携带 `app_id` 且不符 → `403 APP_MISMATCH` |
| 跨域调用与预检（P1-1） | `OPTIONS` 按 `Origin` 查 active apps 白名单决定是否预检放行；业务请求定位 `app_id` 后**再次校验 Origin 属于该 app**，否则 `403 ORIGIN_NOT_ALLOWED`；CORS 只是浏览器侧防护，不能代替身份认证和业务权限校验 |
| 跨 app 复用 Token / session / result | `tokens.token_hash` 全局主键唯一；第 5.8 节**组合外键**保证子表 `(token_hash, app_id)`、`(session_id, token_hash, app_id)`、`(result_id, token_hash, session_id, app_id)` 归属一致；所有查询/写入强制 `AND app_id = ?`；`result_id` 前缀 `<app_slug>_` 与库内 `app_id` 双重校验 |
| app 禁用延迟（P1-2） | 无缓存，实时读 `apps.status`；`apps:disable` 后所有业务接口（含结果回看）立即返回 `403 APP_DISABLED` |
| 客户端篡改结果数据 | 每个 app 独立的 `fruit_code_set` 与 `payload_schema_version`，Zod 按 app 配置动态构建校验器；不合法一律 400 |

### 12.3 CORS 预检与业务请求校验顺序（P1-1）

```ts
// ① OPTIONS 预检：不携带 Token / session，无法定位具体 app
//    实时查是否有任一 status='active' 的 app 允许该 Origin
const origin = request.headers.get('Origin');
if (request.method === 'OPTIONS') {
  const allowed = await isOriginAllowedByAnyActiveApp(env.DB, origin);
  if (!allowed) return new Response(null, { status: 403, headers: baseSecurityHeaders });
  return new Response(null, {
    status: 204,
    headers: {
      ...baseSecurityHeaders,
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    },
  });
}

// ② 业务请求：先由凭证/会话/结果反查 app_id，再校验该 Origin 属于该 app
const app = await getAppById(env.DB, resolvedAppId);          // 实时读，含 status
if (!app || app.status !== 'active') return err(403, 'APP_DISABLED');
if (!isOriginInApp(app.allowed_origins, origin)) {
  return err(403, 'ORIGIN_NOT_ALLOWED');                      // 不写库、不返回业务数据
}
```

**隔离保证**：即使 `Origin = https://a.example.cn` 被 app A 允许，用它携带 app B 的 `t` / `session_id` / `result_id` 访问时，步骤 ② 会定位到 `app_id = B` 并发现该 Origin 不在 B 的白名单中，直接 `403 ORIGIN_NOT_ALLOWED`。CORS 绝不作为身份凭证；非浏览器客户端伪造 Origin 仍受业务归属、有效期与额度校验约束。

### 12.3 每 app 独立规则与新增产品接入

- 每个 `app_id` 配置自己的 `fruit_code_set`（人格编码白名单）与 `payload_schema_version`（结果结构版本）；服务端版本化校验器放在 `src/validation/schemas/v1.ts`、`v2.ts`…，按 `apps.payload_schema_version` 分派。
- 新增产品步骤：① CLI 新增 `apps` 行（含域名白名单、人格编码集合、schema 版本）；② 若结构不同则新增一个 schema 版本文件；③ 前端按接口契约接入。**核心凭证、扣次、事务、Cron 逻辑零改动**。

---

## 13. payload 数据结构及校验规则（M7）

### 13.1 完整字段定义（`schema_version = 1`，对齐前端 `src/types.ts` 的 `Personality`）

顶层 `payload_json` 对象（**严格模式，拒绝一切未知字段**）：

| 字段 | 类型 | 必填 | 约束 |
|---|---|---|---|
| `schema_version` | integer | 是 | 必须等于 `apps.payload_schema_version`（当前 `1`） |
| `fruit_code` | string | 是 | 属于 `apps.fruit_code_set`；且必须等于 `personality.slug` |
| `personality` | object | 是 | 下方 20 个字段，严格模式 |
| `scores` | array | 否 | 元素为 `PersonalityScore`，最多 16 项；仅用于回看调试，不参与算分 |
| `tieBreak` | object | 否 | `TieBreakInfo` 结构，见 13.2 |

`personality` 字段（与前端 `Personality` 接口逐字一致）：

| 字段 | 类型 | 必填 | 长度 / 规则 |
|---|---|---|---|
| `id` | string | 是 | 1–40 字符，禁止 `<` `>` 与控制字符 |
| `fruitName` | string | 是 | 1–40 |
| `slug` | string | 是 | 必须匹配 `^[a-z0-9-]+$`，1–30，且等于顶层 `fruit_code` |
| `name` | string | 是 | 1–40 |
| `catchphrase` | string | 是 | 1–120 |
| `subtitle` | string | 是 | 1–120 |
| `corePersonality` | string | 是 | 1–500 |
| `motivation` | string | 是 | 1–500 |
| `dailyBehaviors` | string[] | 是 | 1–4 项，每项 1–200 |
| `innerConflict` | string | 是 | 1–500 |
| `strengths` | string | 是 | 1–500 |
| `weaknesses` | string | 是 | 1–500 |
| `relationships` | string | 是 | 1–500 |
| `keywords` | string | 是 | 1–200 |
| `behaviorProfile` | string[] | 是 | 1–4 项，每项 1–200 |
| `resonance` | string | 是 | 1–500 |
| `warmEgg` | string | 是（允许空串） | 0–500（官方表全空，保留占位不自行编写） |
| `piercingSummary` | string | 是 | 1–200 |
| `accent` | string | 是 | `^#[0-9A-Fa-f]{6}$` |
| `softBg` | string | 是 | `^#[0-9A-Fa-f]{6}$` |

### 13.2 选填字段结构

- `scores[]` 元素：`{ id: string(1-40), score: number(0-100), displayScore: number(0-100), coreRate: number(0-100), auxRate: number(0-100), generalRate: number(0-100) }`，全部必填、有限数（禁 `NaN`/`Infinity`），最多 16 项。
  - **P1-5 修正**：V1.2 误写 `0–1`；前端 `src/lib/calculator.ts` 第 28 行 `matchRate = (total / maxScore) * 100`，三项 rate 均为 **0–100 的百分数**（内部保留 4 位小数），后端 Zod 已改为 `0–100`。
- `tieBreak`：`{ triggered: boolean, level: 'score'|'core'|'aux'|'general'|'priority'|null, tiedIds: string[] (≤16 项) }`，全部必填。

### 13.3 通用限制与处理方式

| 项 | 规则 |
|---|---|
| 对象键数 | 顶层 ≤ 5 键，`personality` 恰好 20 键；嵌套深度 ≤ 3 |
| 字符串 | 禁止 `<`、`>` 及 ASCII 控制字符（`\u0000-\u001F`，换行按前端实际文案评估；当前官方文案无换行） |
| 字节限制 | 规范化后的 `payload_json` UTF-8 ≤ 4096 字节；整个 HTTP 请求体 ≤ 8192 字节（超出 `413`） |
| 未知字段 | Zod `.strict()` 拒绝 → `400 INVALID_PARAMS`，**不扣次、不写库** |
| 超长 / 类型错误 / 非法色值 | 同上，`400 INVALID_PARAMS` |
| `fruit_code` 非法或不在 `apps.fruit_code_set` | `400 INVALID_PARAMS`；与 `personality.slug` 不一致 → `400 FRUIT_CODE_MISMATCH` |
| `schema_version` 不符 | `400 SCHEMA_VERSION_MISMATCH` |
| `Content-Type` 非 `application/json` | `415 UNSUPPORTED_MEDIA_TYPE` |

### 13.4 `fruit_code` 合法取值

V1.3 采用前端 `src/data/personalities.ts` 实际使用的 16 个英文 `slug`（与 `public/characters/<slug>.png` 对应，已逐项核对 16/16 一致，见第 13.6.3 节），配置在 `apps.fruit_code_set`：

```
tomato, durian, strawberry, lychee, rambutan, passionfruit, bergamot,
ugly-orange, green-mango, watermelon, raspberry, mangosteen, avocado,
banana, pomegranate, kiwi
```

> 说明：定档资料中的 `FRUIT_01–16` 是人格编号。若后续决定改用编号作为 `fruit_code`，只需更新 `apps.fruit_code_set` 与前端上报值，核心凭证逻辑不变；本版不视为产品规则变更，实施前在动手第一日确认一次即可。

### 13.5 `payload_hash` 与幂等使用

1. Zod 校验通过后，对**整个顶层 `payload_json` 对象**（含 `schema_version`、`fruit_code`、`personality` 及选填字段）执行规范化：
   - 递归按 key 的 UTF-16 code unit 字典序排序；
   - 移除所有对象成员间的空白（字符串内部空白保留）；
   - 数字按 JSON 标准序列化（禁止 `-0`、`NaN`、`Infinity`）；
   - UTF-8 编码后计算 `SHA-256`，取小写 hex（64 字符）。
2. 存入 `results.payload_hash` 与 `deduct_log.payload_hash`。
3. 幂等判断（第 9 章步骤 3）：同一 `session_id` 历史记录的 `payload_hash` 与当前请求一致 → 返回原 `result_id`；不一致 → `409 PAYLOAD_CONFLICT`。
4. 前后端共用相同规范化规则；实施阶段提供固定测试向量（至少 3 组，含中文与空字符串），由 Vitest 双端校验。

### 13.6 前后端 payload 实际核对表（P1-5）

**核对范围（真实前端源码，2026-12-28）**：`src/types.ts`、`src/data/personalities.ts`（16 条完整对象）、`src/lib/fruit-scoring.ts`、`src/lib/calculator.ts`、`src/components/Result.tsx`、`src/hooks/useTestState.ts`；并对 `src/` 全文检索 `/api/`、`canonicalJson`、`payload_hash`、`activation_request_id`、`fetch(`。

**结论先行**：
- 静态字段与 16 型白名单**已逐项核对完成**（下表）；发现 1 处后端数值范围错误（`coreRate/auxRate/generalRate` V1.2 写 `0–1`，前端实际 `0–100`），已在 13.2 修正。
- **前端目前尚未实现任何 API 提交逻辑**：全文仅 `src/lib/exportImage.ts` 有一处 `fetch(dataUrl)`，无 `/api/*` 调用、无 `canonicalJson`、无 `payload_hash`、无 `activation_request_id`。因此「前端实际提交的数据结构」与「双端 hash 一致性」**无法在文档阶段核对完成，明确标记为待联调（V-4）**，不得声称已核对完成。

#### 13.6.1 `personality` 20 字段逐项对照

| 字段 | 前端类型（`src/types.ts`） | 16 条实际值统计 | 后端 Zod 规则 | 结论 |
|---|---|---|---|---|
| `id` | string | 4–7 字，16/16 存在 | 1–40，禁 `<>`/控制字符 | 一致 |
| `fruitName` | string | 4–7 字 | 1–40 | 一致 |
| `slug` | string | 4–12 字，16 个英文 slug | `^[a-z0-9-]+$`，1–30，等于 `fruit_code` | 一致 |
| `name` | string | 4–7 字 | 1–40 | 一致 |
| `catchphrase` | string | 12–19 字 | 1–120 | 一致 |
| `subtitle` | string | 11–21 字 | 1–120 | 一致 |
| `corePersonality` | string | 28–52 字 | 1–500 | 一致 |
| `motivation` | string | 26–49 字 | 1–500 | 一致 |
| `dailyBehaviors` | string[] | 16 条均 4 项，每项 10–27 字 | 1–4 项，每项 1–200 | 一致 |
| `innerConflict` | string | 21–35 字 | 1–500 | 一致 |
| `strengths` | string | 17–26 字 | 1–500 | 一致 |
| `weaknesses` | string | 18–28 字 | 1–500 | 一致 |
| `relationships` | string | 20–40 字 | 1–500 | 一致 |
| `keywords` | string | 20–24 字 | 1–200 | 一致 |
| `behaviorProfile` | string[] | 16 条均 4 项，每项 ≤23 字 | 1–4 项，每项 1–200 | 一致 |
| `resonance` | string | 31–44 字 | 1–500 | 一致 |
| `warmEgg` | string | 16 条全为空串 `''` | 0–500（允许空串） | 一致 |
| `piercingSummary` | string | 22–32 字 | 1–200 | 一致 |
| `accent` | string | 16/16 匹配 `#RRGGBB` | `^#[0-9A-Fa-f]{6}$` | 一致 |
| `softBg` | string | 16/16 匹配 `#RRGGBB` | `^#[0-9A-Fa-f]{6}$` | 一致 |

> 字符安全：前端 `personalities.ts` 共 417 个字符串字面量，无 `<`、`>`、换行或 ASCII 控制字符，满足后端字符串禁则。后端长度上限略宽于当前实际值，是预留文案迭代空间，不构成冲突。

#### 13.6.2 顶层与选填字段对照

| 字段 | 前端来源 | 后端规则 | 结论 |
|---|---|---|---|
| `fruit_code` / `personality.slug` | `evaluation.main.slug` | 16 个 slug 白名单且二者相等 | 一致；前端提交时需显式映射 |
| `schema_version` | 前端暂无 | 固定 `1`，等于 `apps.payload_schema_version` | 需前端新增字段 |
| `personality` | `evaluation.main`（`Evaluation` 接口字段名是 `main`，不是 `personality`） | 20 键严格对象 | **需调整**：前端提交时映射 `personality = evaluation.main` |
| `scores` | `evaluation.scores`（`PersonalityScore[]`，16 项） | `score/displayScore/coreRate/auxRate/generalRate` 均 **0–100**，内部 4 位小数 | **不一致已修正**：V1.2 误写 rate 为 `0–1`，V1.3 改为 `0–100` |
| `tieBreak` | `evaluation.tieBreak`（`triggered`, `level`, `tiedIds`） | `level` 允许 `'score'|'core'|'aux'|'general'|'priority'|null` | 一致（前端 `fruit-scoring.ts` 实际只产生 `core/aux/general/priority/null`，后端兼容类型定义超集） |

#### 13.6.3 16 型 `fruit_code` / slug 白名单核对

前端 `src/data/personalities.ts` 实际 16 个 `slug` 与第 13.4 节白名单**逐字一致（16/16）**：
`tomato, durian, strawberry, lychee, rambutan, passionfruit, bergamot, ugly-orange, green-mango, watermelon, raspberry, mangosteen, avocado, banana, pomegranate, kiwi`。

#### 13.6.4 待联调事项（不可声称已完成）

| # | 事项 | 状态 |
|---|---|---|
| 1 | 前端实际提交的数据结构与后端 Zod strict schema 一致性（含 `evaluation.main → personality`、`schema_version` 注入、未知字段拒绝） | **待联调（V-4）**：前端暂无 `/api/deduct` 实现 |
| 2 | `canonicalJson` 规范化方式（键序、空白、数字序列化）与 `payload_hash`（SHA-256 小写 hex）双端一致性，含 3 组固定测试向量（中文/空串/不同键序） | **待联调（V-4）**：前端暂无实现 |
| 3 | 前端 `activation_request_id` 生成与 `sessionStorage` 重试复用逻辑 | **待联调（V-4）**：前端暂无实现 |
| 4 | `apps:create` 时以第 13.6.3 节 16 个 slug 写入 `fruit_code_set` | 实施阶段第 4 步执行 |

---

## 14. Cron 清理机制

配置 `wrangler.toml`：

```toml
[triggers]
crons = ["0 3 * * *"]   # 每天 03:00 UTC（北京时间 11:00）
```

Cron 处理器（**仅同步 `status` 列，不删除任何记录**）：

```sql
UPDATE tokens
   SET status = 'expired', updated_at = ?
 WHERE (status = 'unused'
        AND delivered_at IS NOT NULL
        AND delivered_at + 604800 <= ?)
    OR (status = 'active'
        AND (used_count >= 3
             OR first_open_at IS NULL
             OR first_open_at + 259200 <= ?));
```

**M3 关键修复**：`status = 'active'` 分支中已彻底删除 V1.1 的 `delivered_at + 604800 <= ?`。第 6 天激活的凭证在第 8 天不会被 Cron 误标 `expired`。

- 所有接口依然**实时判定**有效期（第 7 章），不依赖 Cron 先跑；Cron 只用于查账与库存统计一致性。
- 边界统一 `>=` 为失效；`delivered_at IS NULL` 的未发货凭证永不被 Cron 清理。

---

## 15. CLI 运维命令（本地受控，无公网管理接口；P1-3 Token 安全）

### 15.1 硬规则（禁止明文 Token 进入命令行参数）

1. **禁止任何命令使用 `--token <明文或完整URL>`**；CLI 参数解析器检测到 `--token` 立即报错退出，防止误用。
2. 查询与管理**优先使用 `--hash <64位SHA-256 或前8位>`**：支持前缀唯一匹配，歧义或不存在则报错；hash 来源于 `tokens:generate` 产出的本地 manifest（含序号 / `batch_id` / `token_hash`），或由平台导出的订单↔卡密映射在本地计算摘要。
3. 必须处理明文 Token 的场景，统一采用**文件 / 标准输入 / 隐藏输入**，不进入 Shell history、进程参数或日志：
   - `--stdin`：逐行从标准输入读取明文 URL（如 `pbpaste | npm run cli -- tokens:mark-delivered --stdin --order-id <ID> --at <ISO>`）；
   - `--file <csv>`：CSV 文件权限 `0600`，导入后加密归档或销毁；
   - `--prompt`：交互式隐藏输入（不回显）。
4. 所有 CLI 日志与 `delivery_audit` 只输出 `token_hash` 前 8 位与订单号，**绝不输出完整 URL、明文 Token 或完整 `token_hash`**；操作者不得把含明文 URL 的命令直接粘贴到终端。

### 15.2 命令清单

| 命令 | 用途 | 关键防护 |
|---|---|---|
| `tokens:generate --app-id <ID> --count 200 --batch <ID> --domain <URL>` | 生成 128-bit token，明文只落 `tokens-export-<batch>.txt`（权限 `0600`） | 导出文件已被 `.gitignore`；生成后立即纳入本地加密归档或销毁；同时输出 manifest 供 `--hash` 查询 |
| `tokens:import --batch <ID>` | 只把 `SHA-256(token)` 写入 D1（`delivered_at = NULL`） | 幂等导入，重复不覆盖 |
| `tokens:import-delivery --file <csv>` | 从发货平台导出逐条写入 `delivered_at` + `order_id` | 文件权限 `0600`；校验 CSV 列映射与时间范围；写 `delivery_audit` |
| `tokens:mark-delivered --stdin --order-id <ID> --at <ISO>` | 从 stdin 单条实际发货时刻标记（明文不进参数） | `WHERE delivered_at IS NULL` 防重复；写审计 |
| `tokens:mark-delivered --prompt --order-id <ID> --at <ISO>` | 隐藏输入单条标记 | 同上 |
| `tokens:mark-delivered --batch <ID> --at <ISO> --confirm-simultaneous` | 批次统一标记（仅确证同时发货） | 缺 `--confirm-simultaneous` 拒绝；写审计 |
| `tokens:mark-delivered --hash <前8位或全量> --at <ISO> --reason <文本>` | 受控修正历史发货时间 | 必须给 `--reason`；旧/新值写 `delivery_audit` |
| `tokens:status --hash <前8位或全量>` | 查单条状态、发货/激活时间、已用次数 | 不输出他人 `result_id`；日志脱敏 |
| `tokens:deduct-log --hash <前8位或全量>` | 查扣次记录与 `result_id` | 同上 |
| `tokens:revoke --hash <前8位或全量> \| --batch <ID>` | 手动作废单条或整批 | `status='expired'`，不删结果；写审计 |
| `tokens:stats --app-id <ID>` | 库存统计（未发货/未激活/已激活/已用完/已过期） | 只读 |
| `apps:create` / `apps:origins` / `apps:disable` | 管理多产品配置（实时生效，见第 12.1 节） | 写 `config_audit`；不开放公网路由 |

所有命令在本地受控环境通过 Wrangler 执行，依赖本机 Cloudflare 凭证；日志一律脱敏（只输出 `token_hash` 前 8 位）。

---

## 16. 安全设计（M5）

### 16.1 Token 传输与防泄露

| 环节 | V1.3 措施 |
|---|---|
| 入口 URL | 业务上不可避免含 `?t=TOKEN`（用户从小红书点入）；落地页响应头强制 `Referrer-Policy: no-referrer`、`Cache-Control: no-store`；禁止第三方统计/广告脚本 |
| 所有 API 传 Token | **一律 POST + JSON body**（`/api/status`、`/api/activate`）；`GET /api/status?t=` 与 `GET /api/activate?t=` 均返回 `405` |
| 激活后 | 前端 `history.replaceState(null, '', location.pathname)` 立即清除地址栏 Token；后续只传 `session_id`，`sessionStorage` 存 `activation_request_id` 与 `session_id` |
| 存储 | Token 只存 `SHA-256` 摘要；明文清单仅本地一次性导出，导入发货工具后加密归档或销毁 |
| CLI（P1-3） | 禁止 `--token` 明文参数；查询用 `--hash`，明文用 `--stdin` / `--file` / `--prompt`；日志与审计只出现 `token_hash` 前 8 位 |
| 日志 | 统一 JSON 日志中间件（第 19.4 节），绝不记录完整 URL、query string、请求体、Token 明文、完整 `session_id`、`payload_json` |
| 传输 | 全站 HTTPS + HSTS；CORS 白名单 + `Vary: Origin` + Origin↔app 双重校验 |

### 16.2 会话凭证安全

- `session_id` 为 128-bit CSPRNG，服务端落库绑定 `token_hash` + `app_id`，有效期至凭证 72h 截止；前端存 `sessionStorage`，关闭标签即失效。
- `/api/deduct` 只用 `session_id`，不传 Token；所有 SQL 绑定归属校验。
- `result_id` 同为 128-bit CSPRNG + `<app_slug>_` 前缀，不可枚举。

### 16.3 限流与通用防护

- Worker 内存滑动窗口按 IP 与 `token_hash` 双维度近似限流（V-3：免费版非全局严格）；叠加 Cloudflare 平台自带防护与数据库侧条件更新硬约束。若需严格全局限流，开启付费 Cloudflare Rate Limiting。
- 所有 SQL 一律 `.prepare().bind()`，禁止字符串拼接；请求体 > 8 KB → `413`；非法 JSON → `400`；错误响应仅固定错误码与文案。
- 前端按纯文本渲染结果字段，禁止 `dangerouslySetInnerHTML`；响应带 `X-Content-Type-Options: nosniff`。

---

## 17. 异常处理与错误码

### 17.1 统一异常流程

```
请求入口 → 生成 request_id（crypto.randomUUID）
        → 解析 body（限制 8192B / JSON 解析错误 → 400 INVALID_JSON）
        → CORS 与 Origin 校验 → 路由分发 → Zod 校验 → 业务处理
        → 成功：安全响应头 + X-Request-Id
        → 异常：分类映射固定错误码，console.error 输出脱敏结构化日志，返回统一错误体
```

### 17.2 错误码表

| HTTP | code | 场景 |
|---|---|---|
| 400 | `INVALID_JSON` | 非法 JSON |
| 400 | `INVALID_PARAMS` | 参数/字段/长度/类型/未知字段/`fruit_code` 白名单不合法 |
| 400 | `SCHEMA_VERSION_MISMATCH` | `payload.schema_version` 与 app 配置不符 |
| 400 | `FRUIT_CODE_MISMATCH` | 顶层 `fruit_code` 与 `personality.slug` 不一致 |
| 400 | `INVALID_TOKEN` | Token 格式不合法（非 base64url 128-bit 形态） |
| 403 | `APP_MISMATCH` | 客户端传入 `app_id` 与库内归属不符，或 `result_id` 归属不符 |
| 403 | `APP_DISABLED` | `apps.status = 'disabled'`（实时判定，禁用立即生效） |
| 403 | `ORIGIN_NOT_ALLOWED` | 业务请求定位 `app_id` 后，当前 `Origin` 不属于该 app 的 `allowed_origins` |
| 404 | `NOT_FOUND` | Token / `result_id` 不存在 |
| 405 | `METHOD_NOT_ALLOWED` | GET 访问 `/api/status`、`/api/activate` 等 |
| 409 | `SESSION_INVALID` | 会话不存在、过期且无历史扣次、已消费且无历史扣次 |
| 409 | `NOT_ACTIVATED` | 会话存在但凭证尚未激活 |
| 409 | `PAYLOAD_CONFLICT` | 同会话重发内容与原 `payload_hash` 不一致 |
| 409 | `EXPIRED` | 已激活超 72h 或未激活超 7d |
| 409 | `QUOTA_EXHAUSTED` | `used_count >= 3` 或并发下最后 1 次被抢走 |
| 409 | `CONCURRENT_CONFLICT` | 并发写冲突且非幂等命中，可安全重试 |
| 410 | `NOT_DELIVERED` | `delivered_at IS NULL`，尚未发货 |
| 413 | `PAYLOAD_TOO_LARGE` | 请求体 > 8192 字节 |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | `Content-Type` 非 `application/json` |
| 429 | `RATE_LIMITED` | 触发近似限流 |
| 500 | `INTERNAL_ERROR` | 未预期异常 / 数据不一致（如 `ORPHAN_DEDUCT_LOG`） |

---

## 18. 自动化测试方案

**测试栈**：Vitest（单元 + Miniflare 本地 D1 集成），CI 必跑；真实 D1 在 staging 跑关键事务与并发冒烟。

### 18.1 继承 V1.1 的 15 条用例

T01 同会话连提 10 次仅扣 1 次 · T02 `used_count=2` 并发 2 会话仅 1 成功 · T03 用尽后拒绝 · T04 跨 `app_id` 隔离 · T05 伪造 `fruit_code` · T06 自造 `session_id` · T07 改客户端时间无效 · T08 链接预览/GET 不激活 · T09 7 天边界 `-1s/整点/+1s` · T10 未发货不过期 · T11 事务异常无半成功数据 · T12 断网同 payload 恢复 · T13 非法 JSON/超大/SQL 注入/XSS · T14 `result_id`/`session_id` 不可枚举 · T15 过期后凭 `result_id` 回看。

### 18.2 V1.2 新增用例（继续有效）

| # | 用例 | 预期 |
|---|---|---|
| T16 | **幂等优先于会话过期**：`deduct` 已成功但响应丢失，随后会话已标记消费/已过期，用同 `payload_hash` 重发 | 返回原 `result_id`、`recovered=true`，不重复扣次；改 payload 重发 → `409 PAYLOAD_CONFLICT`（M1） |
| T17 | **故障注入**：第 ④ 条 SQL 影响 0 行 / 抛错（第 10.5 节保留并完善） | 第 ⑤ 条 `tx_guard` CHECK 失败，D1 回滚整批；`used_count`、`deduct_log`、`results`、`consumed_result_id` 全部不变（M2，V-1） |
| T18 | **第 6 天激活跨第 7 天**：`t0+6d` 激活，`t0+8d` 提交；Cron 在 `t0+7d` 后运行 | 提交成功且 `tokens.status` 仍为 `active`；激活后满 72h 才 `409 EXPIRED`，Cron 不误标（M3） |
| T19 | **Token 传输与日志脱敏**：GET `/api/status?t=`、`/api/activate?` 与 POST body 对比；检查日志输出 | GET 均 `405`；日志无完整 Token / query / body / 完整 `session_id`（M5） |
| T20 | **多 app 与 schema 隔离**：两 app 不同 `fruit_code_set`、`payload_schema_version`、Origin；跨 app 访问 | CORS 精确匹配；跨 app `403`/`404`；版本不符 `400 SCHEMA_VERSION_MISMATCH`（M6/M7） |
| T21 | **发货时间保护**：重复标记、修改历史时间无 `--reason`、批次标记无 `--confirm-simultaneous` | 分别 `ALREADY_DELIVERED` / 拒绝 / 拒绝；合法修正写 `delivery_audit`（M4） |
| T22 | **payload 严格校验**：未知字段、超长字符串、数组 > 4、非法色值、`fruit_code ≠ slug`、超 8 KB | 全部 `400` / `413`，不扣次、不写库（M7） |
| T23 | `canonicalJson` 固定向量（含中文、空串、键序不同） | 前后端 hash 一致；键顺序变化不影响 hash，字段值变化必变 hash（前端实现待联调 V-4） |

### 18.3 V1.3 新增用例（P0 / P1 验收）

**P0-1 事务与外键顺序（T24–T30 详细注入方式与断言见第 10.5 节）**：T24 正常扣次完整写入 · T25 中间 SQL 失败整批回滚 · T26 `results` 插入失败无扣次 · T27 `deduct_log` 插入失败无部分成功 · T28 `tx_guard` 断言失败整批回滚 · T29 并发不突破 3 次上限 · T30 数据库错误分类校准（幂等唯一键 / `tx_guard` CHECK / 外键 / 其他异常）。

**P0-2 多人共享链接独立 session**：

| # | 用例 | 预期 |
|---|---|---|
| T31 | A、B 使用同一条链接，各自生成不同 `activation_request_id` 分别激活 | 获得**不同** `session_id`；`first_open_at` 只由首个请求写入且不重置 |
| T32 | A 提交结果后，B 用自己 session 提交**不同** payload | B 正常提交成功，返回独立 `result_id`，不触发 `PAYLOAD_CONFLICT`；`used_count=2` |
| T33 | 同一浏览器重复激活（同 `activation_request_id` 重试） | 返回**相同** `session_id`，不新建会话、不重复写 `first_open_at` |
| T34 | 两个用户同时激活同一链接（不同 `activation_request_id` 并发） | 不发生 session 错误复用，两条 `answer_sessions` 独立，无重复创建与异常 |
| T35 | 三个不同 session 依次用同一凭证提交不同测试结果 | 三次均成功，`results` 与 `deduct_log` 各 3 行、内容各自独立，`used_count=3` |
| T36 | 第 4 次提交（任意 session） | `409 QUOTA_EXHAUSTED`，不新增 `results` / `deduct_log` |
| T37 | `used_count=2` 时两个不同 session 同时争抢最后一次额度 | 仅 1 个成功（`used_count=3`），另 1 个 `409 QUOTA_EXHAUSTED`，无半成功数据 |

**P1 补强**：

| # | 用例 | 预期 |
|---|---|---|
| T38 | CORS 预检与 Origin↔app 双重校验：OPTIONS 无 body；用 app A 的 Origin 携带 app B 的 `t` / `session_id` / `result_id` | OPTIONS 按 active apps 白名单放行/拒绝；业务请求定位 B 后返回 `403 ORIGIN_NOT_ALLOWED`，不写库、不返回数据（P1-1） |
| T39 | `apps:disable` 后无任何等待，立即调用 activate / deduct / result | 全部 `403 APP_DISABLED`，禁用 0 秒生效（P1-2） |
| T40 | CLI 安全：传 `--token <明文URL>`；用 `--hash <前8位>`；用 `--stdin` 标记发货 | `--token` 被拒绝；`--hash` 唯一匹配成功、歧义报错；`--stdin` 明文不进命令行参数、进程参数与日志（P1-3） |
| T41 | 组合外键归属：尝试把 app B 的 session 写入 app A 的 `results` / `deduct_log` | D1 组合外键拒绝；应用层亦返回 `403 APP_MISMATCH`，无跨 app 数据（P1-4） |

**验收门槛**：41/41 通过（T23 前端部分随 V-4 联调关闭）；T02、T17、T24–T30、T31、T34、T37 必须在本地 Miniflare 与 staging 真实 D1 双环境通过。

---

## 19. 部署与环境管理

### 19.1 环境隔离

`wrangler.toml` 按环境绑定**不同 D1 数据库**：

```toml
name = "fruit-pass-api"
main = "src/index.ts"
compatibility_date = "2026-12-28"

[[d1_databases]]
binding = "DB"
database_name = "fruit-pass-local"
database_id = "<local-or-dev-id>"

[env.staging]
name = "fruit-pass-api-staging"
[[env.staging.d1_databases]]
binding = "DB"
database_name = "fruit-pass-staging"
database_id = "<STAGING_D1_ID>"        # 独立数据库

[env.production]
name = "fruit-pass-api"
[[env.production.d1_databases]]
binding = "DB"
database_name = "fruit-pass-prod"
database_id = "<PRODUCTION_D1_ID>"     # 与 staging 完全不同

[env.staging.triggers]
crons = ["0 3 * * *"]
[env.production.triggers]
crons = ["0 3 * * *"]
```

| 环境 | D1 | 用途 | 数据来源 |
|---|---|---|---|
| local | `fruit-pass-local` / Miniflare | 开发与 Vitest | CLI 生成测试 token，禁止明文导出外网 |
| staging | `fruit-pass-staging` | 联调、故障注入、恢复演练 | 测试 token + 前端 staging 域名白名单 |
| production | `fruit-pass-prod` | 正式售卖 | 200 条真实 token + 正式 `.cn` 域名白名单 |

**硬规则**：预发布与生产必须使用不同 D1 数据库，禁止共享 `database_id`；所有迁移先在 local → staging → production 顺序执行。

### 19.2 环境变量与密钥

- 非敏感配置（`allowed_origins`、`fruit_code_set`、`payload_schema_version`）存 `apps` 表，由 CLI 维护。
- 敏感值（Cloudflare API Token、未来可能的平台对接密钥）用 `wrangler secret put <NAME> --env production` 注入；本地用 `.dev.vars`（已 gitignore）；GitHub Actions 用 Repository Secrets。
- **任何明文 token、私钥、API Token 不得进入 Git 仓库**；`.gitignore` 已排除 `tokens-export-*.txt`、`.env*`、`.dev.vars`。

### 19.3 请求 ID、错误码与日志

- 每个请求生成 `request_id = crypto.randomUUID()`，写入响应头 `X-Request-Id` 与错误体。
- 结构化 JSON 日志字段：`request_id, ts, env, method, path（不含 query）, status, error_code, duration_ms, app_id（若有）, token_hash_prefix（token_hash 前 8 位，可选）`。
- **禁止记录**：完整 URL/query、请求体、Token 明文、完整 `session_id`、`payload_json`、用户个人信息；异常对象只记录 `name` 与固定错误码，不输出堆栈到响应。
- 关键异常（`ORPHAN_DEDUCT_LOG`、`DEDUCT_BATCH_FAILED`、`APP_MISMATCH` 突增）记录 `level: error` 供人工排查。

### 19.4 CI（GitHub Actions）

`.github/workflows/ci.yml` 在 PR 与 `develop` push 时执行：

```yaml
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20', cache: 'npm' }
      - run: npm ci
      - run: npm run typecheck        # tsc --noEmit
      - run: npm test -- --run        # vitest run
      - run: npx wrangler deploy --dry-run --env staging
```

发布：合并 `develop` → `master` 后手动触发 `wrangler d1 migrations apply production` 与 `wrangler deploy --env production`（不在 CI 自动写生产库）。

### 19.5 API 文档维护

- `docs/openapi.yaml` 维护 OpenAPI 3.1 契约，包含全部 4 个业务接口与错误码表；接口变更必须同 PR 更新文档，CI 用校验脚本检查 YAML 语法与响应 schema 一致性。
- 前端对接说明在阶段 9 随 `docs/frontend-integration.md` 输出（含 `sessionStorage` 恢复、`result_id` 回看、URL 清理）。

---

## 20. 备份与恢复方案

### 20.1 备份

- **D1 Time Travel 始终开启**（无需手动开启、无额外费用）：免费版保留 7 天、付费版 30 天，可恢复到窗口内任意分钟；生产建议升级 Workers Paid（$5/月）换取 30 天窗口。
- 迁移与批量写入前记录 bookmark：`wrangler d1 time-travel info fruit-pass-prod`。
- 另提供本地离线导出命令用于长期归档（可选，按月执行并加密保存）：`wrangler d1 export fruit-pass-prod --output backup-<date>.sql`（具体子命令以当前 Wrangler 版本为准，实施时验证）。

### 20.2 恢复与演练

- 恢复命令（**原地覆盖、破坏性操作，仅生产事故时执行**）：
  ```bash
  wrangler d1 time-travel info fruit-pass-prod --timestamp="<故障前 ISO 时间>"
  wrangler d1 time-travel restore fruit-pass-prod --bookmark=<bookmark>
  ```
  恢复会取消在途查询/事务，并返回可用于撤销的旧 bookmark（可回滚）。
- **恢复演练（每季度一次，只在 staging）**：
  1. 在 staging 造一组可识别测试数据（含 1 条已激活 2 次、1 条已过期、1 条已生成结果）。
  2. 记录当前 bookmark；执行一次模拟误操作（如误改状态），记录事故时刻。
  3. 用 Time Travel 恢复到事故前 10 分钟 bookmark。
  4. 核验：`PRAGMA quick_check` = `OK`、`PRAGMA foreign_key_check` 为空、`tokens` 行数一致、关键 token 的 `status/used_count/delivered_at/first_open_at` 与快照一致、凭 `result_id` 能回看结果、随后 1 次正常扣次仍幂等正确。
  5. 输出演练报告（时间、bookmark、校验结果、耗时），记录到仓库 `docs/drills/`。

---

## 21. 开发实施顺序

| 阶段 | 任务 | 可验证产出 |
|---|---|---|
| 1 | 初始化仓库结构、`wrangler.toml`（三环境）、TS/Zod/Vitest/CI 配置 | `npm run typecheck`、`npm test` 空跑通过；`wrangler dev --env local` 启动 |
| 2 | 执行 `migrations/0001_init.sql`（含组合外键与 `activation_request_id`），核对 CHECK / 唯一键 / 组合外键 / 索引；**实测第 0 节 V-1/V-2** | 本地 D1 建表成功；`PRAGMA foreign_key_check` 为空；`tx_guard` 断言与正常扣次外键顺序验证通过（T24/T28/T30） |
| 3 | 实现公共层：`request_id`、安全响应头、CORS 预检与 Origin↔app 双重校验、错误码映射、脱敏日志、近似限流、Zod 校验器与 `canonicalJson` | 单测覆盖非法输入、hash 向量 T23、CORS T38 |
| 4 | 实现 `apps:*` 与 `tokens:*` CLI（禁止明文 `--token`，仅 `--hash` / `--stdin` / `--file` / `--prompt`；生成/导入/逐条发货/平台导出/审计/作废/统计） | 生成 200 条、摘要导入、逐条标记发货、审计留痕通过（T21/T40） |
| 5 | 实现 `computeTokenState` + `POST /api/status`、`POST /api/activate`（`activation_request_id` 幂等、独立 session、条件更新 `RETURNING`、实时 apps 检查） | T07 / T08 / T09 / T10 / T18 / T19 / T31 / T33 / T34 / T39 通过 |
| 6 | 实现 `POST /api/deduct`：幂等优先顺序（第 9 章）+ 修正顺序的单 `batch()`（第 10 章）+ `classifyDbError()` 精确分类 | T01 / T02 / T03 / T06 / T11 / T12 / T16 / T17 / T22 / T24–T30 / T32 / T35–T37 / T41 通过 |
| 7 | 实现 `GET /api/result` 与 Cron（第 14 章 SQL） | T04 / T14 / T15 通过；Cron 不误标第 6 天激活凭证 |
| 8 | 全量测试 41/41（含 staging 真实 D1 并发与 T17/T24–T30 故障注入） | 测试报告 |
| 9 | 输出 `docs/openapi.yaml` 与前端对接说明，交前端窗口联调；按第 13.6.4 节关闭 V-4（前端实际提交结构与 hash 一致性） | 联调清单、V-4 关闭记录 |
| 10 | 绑定自有 `.cn` 域名与 CORS 白名单，执行生产迁移与部署；更新 `PROGRESS.md` 并 push `origin/develop` / 合并 `master` | 线上验收清单全绿 |

---

## 22. 上线前验收清单

- [ ] 产品规则核对：一单一链、可转发、共享 3 次、未激活 `delivered_at+7d`、已激活 `first_open_at+72h`、3 次立即失效、前端算分、后端不解释结果、无管理后台、无 AI 解读
- [ ] 幂等顺序核对（第 9 章）：归属 → `deduct_log` → `payload_hash` → 有效期/额度；T16 通过
- [ ] 事务与外键顺序核对（第 10 章）：先 `results` 后 `deduct_log`，全部写在同一个 `batch()`，`tx_guard` 末尾断言，无事后 TS 回滚依赖；`classifyDbError()` 区分幂等唯一键 / 断言失败 / 外键 / 其他异常；T17/T24–T30 在本地与 staging 双环境通过（V-1 关闭）
- [ ] 多人共享独立 session 核对（第 6.3、8 章）：`activation_request_id` 幂等，不同用户独立 session，所有人共享 3 次额度；T31–T37 通过
- [ ] 有效期核对（第 7、14 章）：`activate/status/deduct/Cron` 四处口径一致；第 6 天激活跨第 7 天测试 T18 通过
- [ ] 发货时间核对（第 7.3、15 章）：逐条实际发货时间；无批次统一误标；`delivery_audit` 完整；T21 通过
- [ ] Token 防泄露（第 15、16 章）：所有 API POST body 传 Token，GET 返回 405；CLI 禁止 `--token` 明文参数；激活后清理 URL；日志无敏感数据；T19/T40 通过
- [ ] 多 app 隔离（第 5.8、12、13 章）：`apps` 实时读无缓存、禁用 0 秒生效；CORS 预检 + Origin↔app 双重校验；组合外键与查询强制 `app_id`；`payload.schema_version`；T20/T22/T38/T39/T41 通过
- [ ] 前后端 payload 核对（第 13.6 节）：静态字段与 16 个 slug 已核对；前端实际提交结构与 `canonicalJson`/`payload_hash` 完成联调（V-4 关闭）
- [ ] 技术栈与 CI：Zod + Vitest + Wrangler + SQL migrations + GitHub Actions（typecheck + test + dry-run）全绿
- [ ] 环境隔离：staging 与 production 使用不同 D1 `database_id`；密钥不入库
- [ ] 可观测性：`X-Request-Id`、固定错误码、脱敏日志、异常告警
- [ ] 备份与恢复：production Time Travel 窗口 30 天（付费）、bookmark 记录流程、staging 恢复演练报告
- [ ] 接口文档：`docs/openapi.yaml` 与线上行为一致；前端联调通过
- [ ] 合规与域名：自有 `.cn` 域名完成备案/HTTPS/HSTS 并绑定 Worker（不用 `*.workers.dev` 直接售卖）

---

## 附录 A：待验证项与待拍板项

**待验证（实施阶段第 2 步必须关闭）**
- V-1：`tx_guard` 断言 + D1 `batch()` 回滚 + P0-1 新 SQL 顺序下正常扣次不触发外键错误，在 Miniflare 与真实 D1 双环境通过 T17 / T24–T30
- V-2：D1 外键（含 P1-4 新增组合外键）constraint enforcement 默认状态与 `PRAGMA foreign_key_check`
- V-3：免费版近似限流是否满足业务，否则评估付费 Rate Limiting
- V-4（待联调）：前端当前无 API 提交与 `canonicalJson`/`payload_hash` 实现，按第 13.6.4 节在阶段 9 联调关闭

**待拍板（不阻塞本地开发，上线前确认）**
1. 自动发货平台能否导出「订单号 ↔ 卡密 ↔ 发货时间」？能则走 `tokens:import-delivery`，否则 CLI 逐条标记（第 7.3 节）。
2. `fruit_code` 采用前端 16 个 `slug`（V1.3 已核对 16/16 一致）；若改用定档的 `FRUIT_01–16`，仅需改 `apps.fruit_code_set` 与前端上报值。
3. 自有 `.cn` 后端域名与前端 CORS 白名单域名。

## 附录 B：参考的官方文档

- Cloudflare D1 · Workers Binding API（`batch()` 单 SQLite 事务、失败整批回滚、`UPDATE` 0 行不回滚）：https://developers.cloudflare.com/d1/worker-api/d1-database/#batch
- Cloudflare D1 · SQL statements（事务控制语句拒绝、`UPDATE ... WHERE ... RETURNING`、PRAGMA）：https://developers.cloudflare.com/d1/sql-api/sql-statements/
- Cloudflare D1 · Query a database（Conditional atomic updates、SQLite-backed Durable Object 替代路径）：https://developers.cloudflare.com/d1/best-practices/query-d1/#conditional-atomic-updates
- Cloudflare D1 · Return objects（`D1Result.meta.changes`）：https://developers.cloudflare.com/d1/worker-api/return-object/
- Cloudflare D1 · Time Travel and backups（7 天 / 30 天、恢复与撤销）：https://developers.cloudflare.com/d1/reference/time-travel/

> 本文件为 V1.3 技术设计方案，审查通过后按第 21 章开始实施；**本轮不编写 Worker 项目代码**。
