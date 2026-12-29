# 水果人格测试｜后端方案 V1.1 完整修订稿

> 基于 `docs/backend-plan-v1.md` 修订，状态：**待审查，暂不写后端代码**。  
> 修订依据：用户 2026-12-28《后端开发方案 V1.1 补充修改指令》及「后端独立 Git 仓库」决策。  
> 技术架构保持 Cloudflare Workers + D1；产品规则（一单一链、链接可转发、共享 3 次、72 小时、前端算分/后端只管额度与存储）全部保持不变。  
> **仓库变更（2026-12-28）**：后端不再放在前端仓库 `worker/`，而是**单独新建一个 Git 仓库**作为所有小测试项目的共用凭证服务；第一个接入的是本测试（`app_id=fruit_v1`），以后新项目只新增 `app_id` 与 CORS 白名单域名，后端不改代码。



---

## 0. 先说清楚：原方案冲突与 D1 能力边界

按「无法实现必须说明原因和替代方案、不自行做产品决策」的要求，先列出 6 处冲突/限制：

| #  | 冲突或限制                                           | 原因                                                                                                                      | 替代方案（本稿采用）                                                                                                |
| -- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| C1 | 无法使用 `BEGIN / COMMIT / ROLLBACK` 显式事务           | Cloudflare D1 官方明确拒绝事务控制语句；必须用 `batch()` 把一个 SQLite 事务内的多条语句一起提交                                                        | 扣次三条写全部放进一次 `batch()`，靠条件更新 + `changes()` 守卫 + 唯一键冲突回滚实现全有或全无（见第 5 节，附可执行 SQL/TS）                         |
| C2 | `UPDATE` 匹配 0 行不会让 `batch()` 自动回滚               | D1 文档原文："An `UPDATE` whose `WHERE` clause matches no rows still succeeds. It does not cause D1 to roll back the batch." | 后续 INSERT 用 `SELECT ... WHERE changes() > 0` 守卫；并用 `meta.changes` 断言；T11 专门实测半成功数据                        |
| C3 | 无发货回调时无法精确知道「每单实际发货时刻」                          | 自动发货工具在小红书侧，后端无订单回调                                                                                                     | 增加 `delivered_at` + `batch_id`，用受控本地 CLI 批量标记发货时间（导入即标记或按日标记），逐条也可手动标记；**此口径需你确认，见第 9 节 D2**              |
| C4 | `token_hash = SHA-256(token)` 不可逆，无法从 D1 反推明文链接 | 摘要存储的安全要求                                                                                                               | 生成脚本一次性输出明文链接清单 `tokens-export-<batch>.txt` 供导入发货工具，同时只把摘要写入 D1；清单导入后加密归档/销毁。查账用「原文链接 → 本地算 SHA-256 → 查库」 |
| C5 | 免费版无法做到严格全局的 IP/Token 精确限流                      | 不引入 Redis / 独立服务器；Workers isolate 内存不共享                                                                                 | Worker 内存滑动窗口（单实例近似）+ Cloudflare 平台自带防护 + 数据库侧条件更新硬约束；严格全局限流需开启 Cloudflare 付费 Rate Limiting（见第 9 节 D6）    |
| C6 | 前端算分不可信，不能作为可信运营统计                              | 产品决定后端不算分、不解释结果                                                                                                         | 运营统计只基于 `tokens` / `deduct_log`（发货、激活、扣次、过期），**不统计人格分布**；`results` 仅用于回看                                  |

**额外口径冲突（需你拍板，本稿不自行决定）**：定档文档写人格编号为 `FRUIT_01–FRUIT_16`，但前端 `src/data/personalities.ts` 实际使用中文 `id` 与英文 `slug`。本稿 SQL 白名单暂按前端实际 `slug`（16 个）编写，见第 9 节 D1。

---

## 1. V1 与 V1.1 修改前后差异对照表

| 模块        | V1 原稿                                     | V1.1 修订                                                                                                                       | 性质       |
| --------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------- |
| 激活        | `GET /api/activate?t=`，GET 改状态            | `POST /api/activate`；GET 只读不改状态；重复激活不重置 `first_open_at`；服务端签发会话                                                               | 安全修复     |
| 发货时间      | 用 `created_at` 推 7 天                      | 新增 `delivered_at` + `batch_id`；7 天从 `delivered_at` 算；未发货不过期                                                                   | 数据结构缺失修复 |
| 扣次事务      | 文字描述 `batch()` 原子性                        | 条件更新 + `changes()` 守卫 + `meta.changes` 断言 + 唯一键冲突回滚，给完整 SQL/TS                                                                | 事务漏洞修复   |
| 幂等键       | `UNIQUE(token, session_id, q_index)`，前端自造 | 服务端签发 `session_id`（128-bit CSPRNG，绑定 `token_hash`/`app_id`），`deduct_log` 主键 `(token_hash, session_id)` + `payload_hash` 一致性校验 | 安全修复     |
| 结果安全      | 仅提大小限制                                    | 16 型 `fruit_code` 白名单、字段/类型/深度/长度校验、禁 HTML、128-bit `result_id`、禁公共缓存                                                          | 安全加固     |
| Token 存储  | 明文存储                                      | 仅存 `SHA-256(token)`，配生成/导入/查账/作废流程                                                                                            | 防泄露      |
| Token 防泄露 | CORS 白名单                                  | 全站 HTTPS、`Referrer-Policy: no-referrer`、日志脱敏、禁第三方脚本、激活后清理 URL                                                                 | 防泄露      |
| app_id    | 接口传 `app_id`                              | 一律以数据库查到的归属为准，前端不传或传错即拒                                                                                                       | 隔离加固     |
| 过期判断      | 靠 Cron 同步状态                               | `/api/status`、`/api/deduct` 实时判断；Cron 仅同步状态列                                                                                  | 正确性修复    |
| 数据库约束     | 基本字段                                      | CHECK 约束、非空、唯一、索引、关联与保留策略                                                                                                     | 完整性      |
| 应急管理      | 无                                         | 本地受控 CLI 脚本（无公网管理接口）                                                                                                          | 运维能力     |
| 测试        | 无                                         | 15 条安全测试用例与验收标准                                                                                                               | 验收       |

---

## 2. 数据库完整建表 SQL（`migrations/0001_init.sql`）

```sql
-- 凭证表：token 明文不落库，仅存 SHA-256 摘要
CREATE TABLE IF NOT EXISTS tokens (
  token_hash    TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  app_id        TEXT NOT NULL,
  batch_id      TEXT NOT NULL,
  order_id      TEXT,
  created_at    INTEGER NOT NULL,                 -- 凭证生成时间（不启动 7 天倒计时）
  delivered_at  INTEGER,                          -- 实际发货时间（7 天倒计时起点）
  first_open_at INTEGER,                          -- 首次激活时间（服务端生成，72 小时起点）
  used_count    INTEGER NOT NULL DEFAULT 0 CHECK (used_count BETWEEN 0 AND 3),
  status        TEXT NOT NULL DEFAULT 'unused' CHECK (status IN ('unused', 'active', 'expired')),
  updated_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tokens_app_status ON tokens (app_id, status);
CREATE INDEX IF NOT EXISTS idx_tokens_batch ON tokens (app_id, batch_id);
CREATE INDEX IF NOT EXISTS idx_tokens_delivered ON tokens (delivered_at);

-- 服务端签发的答题会话：一次提交对应一个 session_id，也是幂等键
CREATE TABLE IF NOT EXISTS answer_sessions (
  session_id         TEXT PRIMARY KEY CHECK (length(session_id) >= 22),
  token_hash         TEXT NOT NULL REFERENCES tokens(token_hash),
  app_id             TEXT NOT NULL,
  created_at         INTEGER NOT NULL,
  expires_at         INTEGER NOT NULL,            -- 服务端定义的会话失效时间
  consumed_result_id TEXT REFERENCES results(result_id)
);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON answer_sessions (token_hash, consumed_result_id);

-- 结果表：按 result_id 独立存储，不受 token 过期影响
CREATE TABLE IF NOT EXISTS results (
  result_id    TEXT PRIMARY KEY CHECK (length(result_id) >= 22),
  token_hash   TEXT NOT NULL REFERENCES tokens(token_hash),
  app_id       TEXT NOT NULL,
  session_id   TEXT NOT NULL,
  fruit_code   TEXT NOT NULL CHECK (fruit_code IN (
    'tomato','durian','strawberry','lychee','rambutan','passionfruit',
    'bergamot','ugly-orange','green-mango','watermelon','raspberry',
    'mangosteen','avocado','banana','pomegranate','kiwi'
  )),
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64),
  created_at   INTEGER NOT NULL,
  UNIQUE (token_hash, session_id)
);
CREATE INDEX IF NOT EXISTS idx_results_app ON results (app_id, created_at);
CREATE INDEX IF NOT EXISTS idx_results_token ON results (token_hash);

-- 扣次日志：与 results 1:1，通过 (token_hash, session_id) 关联，承担幂等与查账
CREATE TABLE IF NOT EXISTS deduct_log (
  token_hash   TEXT NOT NULL,
  session_id   TEXT NOT NULL,
  result_id    TEXT NOT NULL REFERENCES results(result_id),
  app_id       TEXT NOT NULL,
  fruit_code   TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  count_after  INTEGER NOT NULL CHECK (count_after BETWEEN 1 AND 3),
  created_at   INTEGER NOT NULL,
  PRIMARY KEY (token_hash, session_id)
);
CREATE INDEX IF NOT EXISTS idx_deduct_app_time ON deduct_log (app_id, created_at);
```

**关联关系与保留策略**

- `tokens 1 ── N answer_sessions ── 0..1 results`（一次答题会话最多一份结果）；`deduct_log` 与 `results` 通过 `(token_hash, session_id)` 严格 1:1。
- 所有表**只增不删**：Cron 只把 `status` 改为 `expired`，不删 `results` / `deduct_log` / `answer_sessions`；链接过期后凭 `result_id` 永远可回看。D1 免费版 5 GB 存储，200 条链接的体量极小。
- 外键关系以 D1 实际 enforcement 为准（D1 支持外键约束），应用层仍显式校验归属。

---

## 3. 时间与过期边界（统一口径）

所有时间为 Unix 秒，全部由服务端 `Date.now() / 1000` 生成，客户端不传时间。常量：`SEVEN_DAYS = 604800`、`SEVENTY_TWO_HOURS = 259200`。

| 规则           | 精确判定                                                                            | 说明                                         |
| ------------ | ------------------------------------------------------------------------------- | ------------------------------------------ |
| 未发货不过期       | `delivered_at IS NULL` 时，即使 `created_at` 超过 7 天也不过期                             | 批量预生成不提前启动倒计时                              |
| 发货后 7 天未打开作废 | `status='unused' AND delivered_at IS NOT NULL AND now >= delivered_at + 604800` | 打开过就不受此条限制                                 |
| 激活后 72 小时截止  | `status='active' AND now >= first_open_at + 259200`                             | 截止边界为严格 `>=`，到 72h 整即失效                    |
| 3 次用尽        | `used_count >= 3` → `expired`                                                   | 与 72h 哪个先到按哪个                              |
| 首次激活前置检查     | `now < delivered_at + 604800` 才允许写入 `first_open_at`                             | 第 6 天打开合法，之后按 72h 计算（可跨过 delivery+7d，见 D3） |

`/api/status`、`/api/deduct`、`/api/activate` 每次都按上述公式**实时判定**，不依赖 Cron 先跑。Cron 每天一次仅把符合条件记录同步为 `status='expired'` 便于查账与统计。

---

## 4. 五个接口的完整请求 / 响应契约

> 业务接口共 4 个（activate / deduct / result / status），另加 Cron；下表的「激活接口」即 `POST /api/activate`（由 V1 的 GET 改来）。  
> 公共约定：仅 HTTPS；`Content-Type: application/json; charset=utf-8`（ deduct/activate）；所有响应 `Cache-Control: no-store`、`Referrer-Policy: no-referrer`、`X-Content-Type-Options: nosniff`；错误统一 `{ "error": { "code": "XXX", "message": "固定文案" } }`，不返回 SQL 或内部异常。

### 4.1 `POST /api/activate`（激活凭证 / 获取或新建答题会话）

- 请求：`{ "t": "<token 明文>", "force_new_session"?: boolean }`
  - `force_new_session=true` 用于「再测一次」：签发新会话，以扣下一次额度；不传或 `false` 时复用当前未消费的会话（保证重复激活与网络中断幂等）。
- 处理：
  1. 计算 `token_hash = SHA-256(t)`，按 `token_hash` 查询并取得数据库 `app_id`（**不信任前端传 app_id**）。
  2. 实时检查 `delivered_at` 与 7 天、72 小时、3 次额度。
  3. 若 `status='unused'`：`UPDATE tokens SET first_open_at=?, status='active', updated_at=? WHERE token_hash=? AND status='unused' AND delivered_at IS NOT NULL AND delivered_at + 604800 > ?`；检查 `meta.changes === 1`，为 0 说明并发下已激活，重读即可（不重置 `first_open_at`）。
  4. 查询未消费且未过期的会话；无则生成 `session_id = base64url(crypto.getRandomValues(16 bytes))`（128-bit 熵）并写入 `answer_sessions`。
- 成功响应 `200`：

```json
{ "status": "active", "used_count": 0, "remaining": 3,
  "expires_at": 1767000000, "session_id": "9xK...", "session_expires_at": 1767000000 }
```

- 失败：`400 INVALID_TOKEN` / `410 NOT_DELIVERED`（未标记发货）/ `410 EXPIRED` / `429 RATE_LIMITED`。
- **GET 行为**：`GET /api/activate` 直接返回 `405 METHOD_NOT_ALLOWED`，绝不写库；链接预览/爬虫不会激活。

### 4.2 `POST /api/deduct`（提交最后一题、扣次、生成结果）

- 请求：`{ "session_id": "<服务端签发>", "fruit_code": "<16 型之一>", "payload_json": { ... } }`
  - 不需要传 `t` 或 `app_id`，服务端由 `session_id` 反查归属；若前端额外传 `app_id` 且与数据库不符 → `403 APP_MISMATCH`。
- 校验顺序：会话存在且未消费 → `app_id` 归属 → 实时有效期与额度 → `fruit_code` 白名单 → `payload_json` 结构校验（第 6 节）→ 计算 `payload_hash` → 查 `deduct_log` 幂等。
- 成功响应 `200`：`{ "result_id": "fruit_v1_9xK...", "used_count": 1, "remaining": 2, "expires_at": 1767000000 }`
- 失败：`400 INVALID_PARAMS` / `403 APP_MISMATCH` / `409 QUOTA_EXHAUSTED` / `409 EXPIRED` / `409 PAYLOAD_CONFLICT`（同会话提交不同内容）/ `429 RATE_LIMITED`。

### 4.3 `GET /api/result?result_id=<id>`（回看结果）

- 请求参数：`result_id`，可选 `app_id`（传入则必须与库中 `results.app_id` 一致，否则 `403 APP_MISMATCH`）。
- 处理：按 `result_id` 查询 `results`，**不检查 token 是否过期**；前缀 `<app_slug>_` 与库内 `app_id` 双重校验归属。
- 成功响应 `200`：`{ "result_id": "...", "app_id": "fruit_v1", "fruit_code": "...", "payload_json": { ... }, "created_at": 1767000000 }`（`Cache-Control: no-store`）。
- 失败：`404 NOT_FOUND` / `403 APP_MISMATCH`。

### 4.4 `GET /api/status?t=<token>`（只读查询状态）

- 请求：URL 参数 `t`；**只读，不写库、不激活、不启动 72h**。
- 处理：`SHA-256(t)` 查库，按第 3 节实时计算状态，返回脱敏摘要（不返回 `token_hash`、不返回他人 `result_id`）。
- 成功响应 `200`：`{ "status": "unused", "used_count": 0, "remaining": 3, "delivered_at": 1767000000, "first_open_at": null, "expires_at": 1767600000, "has_active_session": false }`
- 失败：`400 INVALID_TOKEN` / `404 NOT_FOUND`。

### 4.5 Cron（每天一次，仅同步状态）

```sql
UPDATE tokens SET status = 'expired', updated_at = ?
WHERE (status = 'unused' AND delivered_at IS NOT NULL AND delivered_at + 604800 <= ?)
   OR (status = 'active' AND (used_count >= 3 OR first_open_at + 259200 <= ? OR delivered_at + 604800 <= ?));
```

---

## 5. 扣次与幂等的具体事务实现（核心）


### 5.1 前置校验与幂等检查

```ts
// 1) 会话校验：只信服务端签发记录，不信任前端自造 session_id
const session = await env.DB.prepare(
  `SELECT session_id, token_hash, app_id, expires_at, consumed_result_id
     FROM answer_sessions WHERE session_id = ?`
).bind(body.session_id).first<SessionRow>();
if (!session || session.consumed_result_id !== null || session.expires_at <= now) {
  return err(409, 'SESSION_INVALID');
}

// 2) 归属与实时有效期（app_id 来自数据库，不来自前端）
const token = await env.DB.prepare(
  `SELECT token_hash, app_id, status, delivered_at, first_open_at, used_count
     FROM tokens WHERE token_hash = ? AND app_id = ?`
).bind(session.token_hash, session.app_id).first<TokenRow>();
if (!token) return err(403, 'APP_MISMATCH');
if (body.app_id !== undefined && body.app_id !== token.app_id) return err(403, 'APP_MISMATCH');
if (token.delivered_at === null || now >= token.delivered_at + SEVEN_DAYS) return err(410, 'EXPIRED');
if (token.status !== 'active' || token.first_open_at === null) return err(409, 'NOT_ACTIVATED');
if (now >= token.first_open_at + SEVENTY_TWO_HOURS || token.used_count >= 3) return err(409, 'QUOTA_EXHAUSTED');

// 3) fruit_code 白名单 + payload 结构校验（见第 6 节）
const payloadHash = sha256Hex(canonicalJson(body.payload_json));
const resultId = `${APP_SLUG}_${base64url(crypto.getRandomValues(new Uint8Array(16)))}`; // 128-bit 熵

// 4) 幂等检查：同一 session_id 重复提交
const prior = await env.DB.prepare(
  `SELECT result_id, payload_hash, fruit_code FROM deduct_log WHERE token_hash = ? AND session_id = ?`
).bind(session.token_hash, session.session_id).first<DeductLogRow>();
if (prior) {
  if (prior.payload_hash !== payloadHash || prior.fruit_code !== body.fruit_code) {
    return err(409, 'PAYLOAD_CONFLICT');
  }
  return json({ result_id: prior.result_id, used_count: token.used_count,
                remaining: 3 - token.used_count, expires_at: token.first_open_at + SEVENTY_TWO_HOURS });
}
```

### 5.2 单次 `batch()` 原子扣次（三条写 + 会话消费）

> D1 官方语义：`batch()` 内所有语句在一个 SQLite 事务中按顺序执行并一起提交；任一条失败则全部回滚。
> 由于「`UPDATE` 匹配 0 行不会报错」，第 2、3、4 条均用 `WHERE changes() > 0` / `EXISTS` 守卫，保证**只有抢到扣次资格才可能写入日志、结果和会话消费标记**。

```ts
let batchResults: D1Result[];
try {
  batchResults = await env.DB.batch([
    // ① 条件扣次：原子抢占最后 1 次额度
    env.DB.prepare(
      `UPDATE tokens
          SET used_count = used_count + 1,
              status = CASE WHEN used_count + 1 >= 3 THEN 'expired' ELSE 'active' END,
              updated_at = ?
        WHERE token_hash = ? AND app_id = ? AND status = 'active'
          AND used_count < 3 AND delivered_at IS NOT NULL AND first_open_at IS NOT NULL
          AND first_open_at + 259200 > ? AND delivered_at + 604800 > ?`
    ).bind(now, session.token_hash, session.app_id, now, now),

    // ② 扣次日志：仅当 ① 影响 1 行时插入；主键唯一键防同会话并发重复
    env.DB.prepare(
      `INSERT INTO deduct_log
         (token_hash, session_id, result_id, app_id, fruit_code, payload_hash, count_after, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0`
    ).bind(session.token_hash, session.session_id, resultId, session.app_id,
           body.fruit_code, payloadHash, token.used_count + 1, now),

    // ③ 结果记录：仅当 ② 影响 1 行时插入；if 失败则整个 batch 回滚 ① 的额度更新
    env.DB.prepare(
      `INSERT INTO results
         (result_id, token_hash, app_id, session_id, fruit_code, payload_json, payload_hash, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE changes() > 0`
    ).bind(resultId, session.token_hash, session.app_id, session.session_id,
           body.fruit_code, JSON.stringify(body.payload_json), payloadHash, now),

    // ④ 标记会话已消费：仅当 ② 确实写入日志
    env.DB.prepare(
      `UPDATE answer_sessions SET consumed_result_id = ?
        WHERE session_id = ? AND consumed_result_id IS NULL
          AND EXISTS (SELECT 1 FROM deduct_log
                       WHERE token_hash = ? AND session_id = ? AND result_id = ?)`
    ).bind(resultId, session.session_id, session.token_hash, session.session_id, resultId),
  ]);
} catch (e) {
  // 唯一键冲突（同一 session_id 并发重复提交）：batch 已整体回滚，额度未被重复扣
  if (isUniqueConstraintError(e)) {
    const winner = await env.DB.prepare(
      `SELECT result_id, payload_hash FROM deduct_log WHERE token_hash = ? AND session_id = ?`
    ).bind(session.token_hash, session.session_id).first<DeductLogRow>();
    if (winner && winner.payload_hash === payloadHash) {
      return json({ result_id: winner.result_id, recovered: true }); // 网络中断恢复
    }
    return err(409, 'PAYLOAD_CONFLICT');
  }
  return err(500, 'INTERNAL_ERROR'); // 不泄漏数据库错误详情
}

const changes = batchResults.map(r => r.meta.changes);
if (changes[0] === 0 && changes[1] === 0 && changes[2] === 0 && changes[3] === 0) {
  return err(409, 'QUOTA_EXHAUSTED'); // 并发下最后 1 次被别人抢走
}
if (changes.join(',') !== '1,1,1,1') {
  return err(500, 'INTERNAL_ERROR'); // 理论上不可达；T11 断言绝不出现
}
return json({ result_id: resultId, used_count: token.used_count + 1,
              remaining: 3 - (token.used_count + 1), expires_at: token.first_open_at + SEVENTY_TWO_HOURS });
```

**实现期必验**：`changes()` 在同一 D1 `batch()` 连接内返回上一条 DML 影响行数是 SQLite 标准行为，但必须在本地 D1 用 T11 实测确认；若不成立，备用方案是给 `tokens` 加 `claim_nonce TEXT UNIQUE` 并用外键约束做守卫（让守卫失败直接触发 batch 回滚），或仅在必要时评估 SQLite-backed Durable Object（会引入额外复杂度，非首选）。

**并发与「最后一次」**：两个请求同时抢最后 1 次时，SQLite 写串行使 ① 只有一个 `changes=1`，另一个 `changes=0` 且 ②③④ 全部 0 行 → 返回 `QUOTA_EXHAUSTED`；先到先得，不超扣、不产生半成功数据。

**网络中断恢复**：前端在 sessionStorage 持久化 `session_id` 与最终 `payload_json`，断网后原样重发 → 命中 `deduct_log` 幂等分支返回第一次的 `result_id`。若用户清空缓存导致 `session_id` 也丢失，则无法自动恢复原结果，但已生成结果仍可凭保存的 `result_id` 回看。

---

## 6. Token 生成、存储、发货标记与安全校验

### 6.1 生成与导入（仅本地 CLI）

```bash
# 1) 生成 200 条（128-bit 随机熵，base64url），明文只落本地导出文件
npm run cli -- tokens:generate --app-id fruit_v1 --count 200 --batch B20261228 --domain https://你的域名.cn
# 输出：tokens-export-B20261228.txt（200 行完整 URL）+ manifest（token_hash / batch_id / 序号）

# 2) 把摘要写入 D1（created_at=now，delivered_at=NULL，unpaid/unused）
npm run cli -- tokens:import --batch B20261228 --local

# 3) 将 tokens-export-B20261228.txt 导入小红书自动发货工具

# 4) 确认上架/发货后，标记该批次 delivered_at（无回调时的安全批量标记）
npm run cli -- tokens:mark-delivered --batch B20261228 --at 2026-12-28T10:00:00+08:00
# 单条补标：tokens:mark-delivered --token <完整URL> --at <ISO 时间>
```

- 明文清单导入后加密归档或销毁；DB 只存 `SHA-256(token)`，日志一律只输出 `token_hash` 前 8 位，绝不记录完整 token。
- 紧急作废：`tokens:revoke --token <完整URL>` 或 `--batch <batchId>`，本地 CLI 执行，不开放公网管理接口。

### 6.2 防泄露

- 全站 HTTPS（含 HSTS）；`Referrer-Policy: no-referrer`；不加载第三方统计/广告脚本。
- 前端 `POST /api/activate` 成功后用 `history.replaceState(null, '', location.pathname)` 清理地址栏 `?t=`，后续所有请求只带服务端签发的 `session_id`。
- CORS 仅允许自有域名白名单（`Vary: Origin`），**CORS 不是身份认证**；所有接口独立校验参数、归属与有效期。

### 6.3 结果数据校验（防止前端上报污染存储）

- `fruit_code` 必须属于 16 型白名单（见建表 SQL 的 CHECK + 应用层常量）。
- `payload_json` 为扁平对象：最多 20 个键，仅允许第 7 节列出的字段；字符串值 ≤ 500 字符；数组仅 `behaviorProfile` / `dailyBehaviors`，元素 ≤ 4 项；嵌套深度 ≤ 2；总字节 ≤ 4096；整体请求体 ≤ 8192 字节。
- 字符串值禁止 `<` `>` 与控制字符（官方文案无需尖括号），`accent` / `softBg` 必须匹配 `^#[0-9A-Fa-f]{6}$`；响应带 `X-Content-Type-Options: nosniff`，前端按纯文本渲染，禁止 `dangerouslySetInnerHTML`。
- `result_id` 使用 `crypto.getRandomValues(16 bytes)`（128-bit 熵）+ `app_slug_` 前缀；`GET /api/result` 返回 `Cache-Control: no-store`，禁止公共缓存；结果回看不受 token 过期影响。
- **不允许客户端上报结果作为可信运营统计**。

### 6.4 限流与通用防护

- 按 IP 与 `token_hash` 两个维度做滑动窗口限流（Worker 内存近似，免费版限制见 C5）；请求体超过 8 KB 直接 `413`；`Content-Type` 非 `application/json` 直接 `415`。
- 所有 SQL 一律 `.prepare().bind()` 参数绑定，禁止字符串拼接；错误响应仅返回固定错误码与文案。

---

## 7. 应急管理 CLI（本地受控环境执行，无公网管理接口）

| 命令 | 用途 |
|---|---|
| `tokens:status --token <完整URL>` | 查单条状态、发货时间、激活时间、已用次数、剩余次数 |
| `tokens:deduct-log --token <完整URL>` | 查该链接全部扣次记录与 `result_id` |
| `tokens:revoke --token <URL> \| --batch <ID>` | 手动作废单条或整批 |
| `tokens:generate / tokens:import` | 生成新 Token 并导入摘要 |
| `tokens:mark-delivered --batch <ID> --at <时间>` | 标记批次发货时间 |
| `tokens:stats --app-id <ID>` | 统计库存（未发货 / 未激活 / 已激活 / 已用完 / 已过期） |

所有命令通过 Wrangler 在本地受控环境执行，依赖本机 Cloudflare 凭证；不在 Worker 暴露任何 `/admin/*` 路由。

---

## 8. 安全测试方案及验收标准（15 条）

| # | 用例 | 预期结果 |
|---|---|---|
| T01 | 同一 `session_id` 连续提交 10 次 | 仅第 1 次扣 1 次，10 次返回同一 `result_id`，`used_count=1` |
| T02 | `used_count=2` 时并发提交 2 个不同会话 | 仅 1 个成功（`used_count=3`），另一个 `409 QUOTA_EXHAUSTED`，`results` 只增 1 行 |
| T03 | `used_count=3` 后继续提交 | `409 QUOTA_EXHAUSTED`，不新增 `results` / `deduct_log` |
| T04 | 跨 `app_id` 访问其他项目 token / `result_id` | `403 APP_MISMATCH` 或 `404`，不返回任何数据 |
| T05 | 伪造 `fruit_code`（如 `hacker`） | `400 INVALID_PARAMS`，不扣次、不写库 |
| T06 | 前端自造 `session_id` 提交 | `409 SESSION_INVALID`，不扣次、不写库 |
| T07 | 修改客户端本地时间后请求 | 服务端时间判定不变，到 72h / 7 天仍 `410 EXPIRED` |
| T08 | 用链接预览/爬虫 GET 页面及 `GET /api/activate` | `first_open_at` 保持 `NULL`，`status` 保持 `unused`，不启动倒计时 |
| T09 | `delivered_at + 604800` 边界（-1s / 整点 / +1s） | 未到可激活，达到即 `410 EXPIRED`（边界口径见 D3） |
| T10 | 生成凭证后未标记 `delivered_at`，`created_at` 超过 7 天 | 不提前过期；标记发货后才开始 7 天倒计时 |
| T11 | 注入数据库异常（约束失败 / 模拟 ③ 插入失败） | 整个 `batch()` 回滚，`used_count` 不变，无半成功数据 |
| T12 | 提交时断网，复用同一 `session_id` 与 payload 重发 | 返回第一次的 `result_id`，不重复扣次；改 payload 重发则 `409 PAYLOAD_CONFLICT` |
| T13 | 非法 JSON、超大请求、SQL 注入串、XSS 标签 | 分别 `400` / `413` / `400`，无 SQL 执行、无 HTML 输出、无异常堆栈泄漏 |
| T14 | 随机猜测 `result_id` 与 `session_id` | 128-bit 熵不可枚举；未命中返回 `404` / `409` |
| T15 | token 过期后凭 `result_id` 回看 | `200` 正常返回 `payload_json`，`Cache-Control: no-store` |

---

## 9. 仍需你确认的产品决策清单

| # | 决策 | 本稿默认处理 | 需你拍板 |
|---|---|---|---|
| D1 | `fruit_code` 口径：定档写 `FRUIT_01–16`，前端实际用 16 个英文 `slug` | 暂按 `slug` 白名单写 CHECK 与校验 | ☐ 选 `slug` 还是 `FRUIT_01–16`（或建立映射） |
| D2 | 无发货回调时 `delivered_at` 如何标记 | 导入发货工具并上架时按批次统一标记 | ☐ 按「导入即发货」还是按实际订单日期逐条标记 |
| D3 | 「发货后 7 天」与「72 小时」叠加解释 | 7 天只约束「未打开」；第 6 天打开后按 72h 走，可跨过 delivery+7d；7 天按 168 小时整算 | ☐ 是否认可「未打开才受 7 天限制」与 168 小时边界 |
| D4 | 激活时机 | 打开页面只做 `GET /api/status`；用户点「开始测试」才 `POST /api/activate` | ☐ 是否按此口径让前端配合 |
| D5 | 地址栏清理 token 后刷新页面 | `sessionStorage` 存 `session_id`，服务端会话表恢复 | ☐ 是否接受（清缓存则无法自动恢复，但凭 `result_id` 仍可回看） |
| D6 | 限流精度 | 免费版 Worker 内存近似限流 + 平台防护 | ☐ 是否接受；若需严格全局限流需开启付费 Cloudflare Rate Limiting |
| D7 | 域名与 CORS 白名单 | 上线前提供自有 `.cn` 后端域名；CORS 白名单按 `app_id` 绑定对应前端域名，多项目可共存 | ☐ 上线前提供即可，不阻塞本地开发 |
| D8 | 管理页 | 已确认 V1 不做，仅附本地 CLI | ☐ 维持不变 |

---


## 10. V1 开发任务拆分及执行顺序

| 阶段 | 任务 | 可验证产出 |
|---|---|---|
| 1 | 初始化后端独立仓库（Wrangler 配置、TS 配置、D1 本地绑定） | `wrangler dev` 可启动本地 D1 |
| 2 | 执行 `migrations/0001_init.sql`，核对 CHECK / 唯一键 / 索引 | 本地 D1 建表成功 |
| 3 | 实现公共层：错误码、时间常量、参数与 payload 校验、限流、安全响应头、CORS 白名单 | 单测覆盖非法输入 |
| 4 | 实现 CLI：`tokens:generate` / `import` / `mark-delivered` / `stats` / `status` / `deduct-log` / `revoke` | 生成 200 条、导出清单、标记发货、查账通过 |
| 5 | 实现 `GET /api/status` 与 `POST /api/activate`（含重复激活幂等与会话签发） | T07 / T08 / T09 / T10 通过 |
| 6 | 实现 `POST /api/deduct` 的 `batch()` 原子扣次与幂等恢复 | T01 / T02 / T03 / T06 / T11 / T12 通过 |
| 7 | 实现 `GET /api/result` 与 Cron 同步 | T04 / T14 / T15 通过 |
| 8 | 跑完整 15 条安全测试（含真实并发压测最后一次额度） | 15/15 通过 |
| 9 | 输出接口契约与前端对接说明，交前端窗口联调 | 联调清单 |
| 10 | 更新 `PROGRESS.md` 并 push `origin/develop` | 提交记录 |

> 本阶段仅审查方案；上述代码在你确认 D1–D8 后再开始。
