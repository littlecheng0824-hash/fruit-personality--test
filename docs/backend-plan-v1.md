# 后端方案评审稿 · 付费链接凭证服务（v1）

> 状态：**已被 `docs/backend-plan-v1.1.md` 取代**，本稿仅保留作差异对照基线。本稿只覆盖「付费链接凭证」这一条线，不包含 AI 解读后端。
> 已确认口径来源：2026-12-27 定档 + 2026-12-28 对话确认，已同步至 `PROGRESS.md`。

---

## 一、我整理出的你的需求

### 业务前提
- 小红书卖链接，**一单一链**；支付和发货都在小红书侧完成，H5 里没有任何支付节点。
- 预生成 200 条随机 token，批量导入小红书自动发货工具；买家拍下后收到一条专属链接。
- 上线需绑定自有 `.cn` 域名（`*.workers.dev` 中国大陆常打不开），NS 托管到 Cloudflare。

### 已拍板的产品口径
| # | 口径 | 来源 |
|---|---|---|
| 1 | 一订单一链接，订单之间不重叠；**不需要**发货工具额外保证「独享卡密」 | 12-28 你确认，原阻塞项关闭 |
| 2 | 链接**不绑定人**，可以转发给朋友；3 次机会和 72 小时由这条链接共享，先到先得 | 12-28 你确认 |
| 3 | 两人同时提交且只剩 1 次：服务端排队，先到者成功出结果，后到者提示「次数已用完」；不会两个都成功或都作废 | 12-28 我建议、你未反对，待随本稿一并确认 |
| 4 | 状态机：`unused` →首次打开变 `active`（服务端记 `first_open_at`，计 72h）→提交最后一题进结果页扣 1 次（最多 3 次）→超时或用尽 `expired`；发货后 7 天未打开自动作废 | 12-27 定档 |
| 5 | 扣次时机：打开、中途退出、回看已生成结果**不扣**；提交最后一题进结果页扣 1；「再测一次」重新出结果扣 1 | 12-27 定档 |
| 6 | **后端只管额度与时效**：不算分、不解释结果、不记录页面停留等行为 | 12-28 你确认 |
| 7 | **算分在前端**；扣次成功时前端把 `fruit_code` + 结果内容 `payload_json` 上报，后端同事务写入 `results` 并返回 `result_id`，供链接过期后凭 `result_id` 回看 | 12-28 你确认 |
| 8 | `first_open_at`、已用次数、72h/7 天是否过期**全部由服务端写入和判定**，计时只信服务器时间；前端改本地时间无效，也不传次数或时间 | 12-28 你确认 |
| 9 | 同一题重复提交/连点不能重复扣次，靠 `deduct_log` 唯一键做幂等 | 12-27 定档 + 12-28 确认 |

### 明确不做的
- 另一条线的「AI 解读后端」（尚未设计，不混入本版）。
- 登录、订单身份绑定、设备指纹（不再尝试区分「本人 vs 朋友」）。
- 页面停留、答题行为分析等埋点。
- 支付、订单系统（都在小红书侧）。
- **v1 不做管理页**（见第四节）。

---

## 二、v1 方案设计

### 架构与代码位置
- **Cloudflare Workers + D1**（不用 KV：写入额度低且非强一致），免费版起步，爆量再升 $5/月（账号级升级，不加服务器）。
- 代码放**同仓库 `worker/`**，与前端 `src/` 并列，不另开仓库；本窗口只动 `worker/`，不碰 `src/`。
- 语言 TypeScript，Wrangler 开发/部署；D1 本地开发用 `--local` 持久化，不依赖线上账号即可自测。
- **从第一天带 `app_id` 通用化**：同一测试卖多条链接只发不同 token；以后做第二个小测试只新增一个 `app_id`，后端不改代码。第二个项目出现后，再把 `worker/` 抽成独立共用仓库。

### 数据表（D1 / SQLite）
```
tokens(token TEXT PRIMARY KEY,
       app_id TEXT NOT NULL DEFAULT 'fruit_v1',
       order_id TEXT,
       created_at INTEGER NOT NULL,
       first_open_at INTEGER,
       used_count INTEGER NOT NULL DEFAULT 0,
       status TEXT NOT NULL DEFAULT 'unused')   -- unused / active / expired
```
> 注：定档原三表未列 `app_id`，此处按「第一天通用化」补上，属于对定档的显式补充。

```
results(result_id TEXT PRIMARY KEY,
        token TEXT NOT NULL,
        app_id TEXT NOT NULL,
        fruit_code TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at INTEGER NOT NULL)

deduct_log(token TEXT NOT NULL,
           session_id TEXT NOT NULL,
           q_index INTEGER NOT NULL,
           result_id TEXT,
           created_at INTEGER NOT NULL,
           UNIQUE(token, session_id, q_index))
```
- 索引：`tokens(app_id, status)`、`results(token)`。
- `deduct_log` 的唯一键是防连点与防并发重复扣次的核心；`results` 按 `result_id` 独立存储，不按 token 覆盖，所以两人各自的结果互不覆盖。
- 时间统一存 Unix 秒（服务端生成），与前端约定 UTC。

### 四个接口（+ Cron）
| 接口 | 作用 | 关键行为 |
|---|---|---|
| `GET /api/activate?t=<token>` | 打开链接 | 查 token + `app_id`；若 `unused` 且未超发货 7 天，写入 `first_open_at = now`、`status='active'`；若已激活且未超 72h/3 次，返回剩余次数和截止时间；过期返回 `expired`。读取与写入时间全用服务端 `now` |
| `POST /api/deduct` | 提交最后一题出结果 | 请求 `{ t, app_id, session_id, q_index, fruit_code, payload_json }`。原子事务内：① 条件更新 `status='active' AND used_count < 3 AND first_open_at 在 72h 内` 的 `used_count + 1`，② 写 `deduct_log`，③ 写 `results` 生成 `result_id`。返回 `{ result_id, used_count, expires_at }`。若 `deduct_log` 唯一键已存在 → 幂等返回同一 `result_id` 不重复扣；若条件更新影响 0 行 → 返回次数用尽/已过期 |
| `GET /api/result?result_id=<id>` | 回看结果 | 凭 `result_id` 返回 `payload_json`，**不检查 token 是否过期**（链接过期后仍可回看） |
| `GET /api/status?t=<token>` | 查询当前状态 | 返回 `status`、`used_count`、`expires_at` 等，供前端展示/校验，不产生写入 |
| Cron（每天一次） | 清理过期 token | 将超发货 7 天未激活、或激活超 72h、或用尽 3 次的 token 标记为 `expired`（不删 `results`） |

**并发与「最后一次」的取舍**：D1 底层 SQLite 写操作串行，配合 `batch()` 原子执行 + 条件更新 `WHERE used_count < 3`，同时提交必然分出先后；先执行的拿到最后 1 次，后执行的看到 `used_count = 3` 返回次数用尽。不做随机、不做平均分配。实现后会用并发请求实测验证。

### 卡密池与域名
- 生成脚本：用 `crypto.getRandomValues` 生成 128-bit 随机 token（base64url 约 22 字符），一次产出 200 条 `unused` 写入 D1，导出为可导入发货工具的文本（每条一行完整 URL `https://域名/?t=<token>`）。
- 后端不负责发货，只提供这 200 条链接的库存来源。

### CORS 与安全
- 仅允许自有域名 / 前端域名跨域访问，不带通配符 `*`。
- 校验 `app_id` 与 token 归属，限制 `payload_json` 大小，避免被当免费存储写垃圾数据。
- 管理类接口（若后续加）必须鉴权，不能裸奔。

### 前端对接边界（供另一窗口参考，本窗口不改）
- 前端在首次打开链接时带 `t` 调 `/api/activate`；进入结果页时带 `t / session_id / q_index / fruit_code / payload_json` 调 `/api/deduct`；结果页 URL 或本地保存 `result_id` 以支持回看。
- 具体前端改造由前端窗口执行，本窗口只交付接口契约与本地联调验证。

---

## 三、下一版本（v2）我打算做的事

> 不塞进 v1，等第一版上线跑出真实售后需求再做。

1. **查账/发链管理页（带密码鉴权）**：按状态筛选 token、查单条链接的激活/扣次/过期情况、补发一条未用链接、手动延期或作废。
2. **运营数据概览**：已发/已激活/已用完/即将过期数量，判断何时补下一批 200 条卡密。
3. **对账导出**：按时间段导出 token 使用明细，和小红书订单核对。
4. **异常告警**：短时间内大量未激活或异常高频访问时提醒（防盗刷/发货故障）。
5. **多 `app_id` 管理界面**：第二个小测试出现后，在同一套后端里新增应用而不改代码。

**过渡方案**：v1 先附一个命令行查账脚本（一条命令看各状态数量、挑一条可用未发链接），几乎零成本，覆盖前期 80% 的查账需求；等不够用了再上管理页。

---

## 四、请你重点确认 / 拍板

| # | 事项 | 我的建议 | 需你确认 |
|---|---|---|---|
| 1 | 整份 v1 需求与方案是否准确、有无漏项 | 按本稿执行 | ☐ |
| 2 | 同时提交只剩 1 次时「先到先得」 | 先到者成功、后到者提示次数用完 | ☐ |
| 3 | 算分在前端、后端只存 `payload_json` 换 `result_id` | 按此实现（后端不校验人格内容） | ☐ |
| 4 | v1 不做管理页，只附查账脚本；v2 再补页面 | 按此执行 | ☐ |
| 5 | 对接细节：发货工具发的是**完整 URL**还是**纯文本码** | 按完整 URL 生成卡密；若工具只发纯码，需买家手动拼链接，建议提前确认 | ☐ |
| 6 | 前端域名（用于 CORS 白名单）与 `.cn` 域名/NS 托管 | 上线前提供即可，不阻塞本地开发 | ☐ |

确认后我就开工 `worker/`，并把确认结论回写 `PROGRESS.md`。
