# 项目进度 · 水果人格测试（最终定档交接）

> **后端新窗口（2026-12-28 起）先读**：本文件「后端定档」+ **`docs/backend-plan-v1.3.2.md`（最新权威方案，覆盖 V1.3.1/V1.3/V1.2/V1.1；R-1 幂等恢复优先 / R-2 发货工具边界）**，旧版保留作差异对照；代码在独立私有仓库 `https://github.com/littlecheng0824-hash/fruit-pass-api.git`（本地 `/Users/apple/WorkBuddy AI/spaces/fruit-pass-api`，`docs/backend-plan-v1.3.2.md` 已同步副本）。后端本地开发已完成（commit `f446ffd` 已推 `develop`）：Worker + 迁移 + CLI + 单元测试 45/45 + 本地集成 46/46，详见后端仓库 `docs/phase-report-local.md`；**真实 Cloudflare D1 / staging 待验证（V-1、T44 等），等用户申请 Worker 账号后填 `database_id` 再跑**。
> 前端新窗口仍读本文件 + `docs/placement-preview.html`。

## 最终定档结论（2026-12-27）

| 项 | 定稿 |
|---|---|
| 产品 | 水果人格测试；48 题、四维度、16 型水果人格、算分与结果分享长图 |
| 技术栈 | React + TypeScript + Vite；**本版纯前端**，后端 API / CORS 暂缓（第 4 条未拍板） |
| 新增硬要求 | **移动端定稿 + 响应式**：以 375×1140 为基准，不同手机宽度等比自适应、不失真、不横向溢出、适配安全区 |
| 工作区 | `/Users/apple/WorkBuddy AI/spaces/2026_12_27_16-27-05`，分支 `develop` |
| 仓库 | `https://github.com/littlecheng0824-hash/fruit-personality--test`（公开），常驻 `master` + `develop` |
| Git 身份 | `littlecheng0824-hash` / `little.cheng0824@gmail.com`；HTTPS PAT 已存钥匙串，push 免输 |
| 版本流程 | develop 随时 push；模块联调通过后合 master 并打 tag；线上 hotfix/* 用完即删；回滚用 revert |

## 定档资料与权威口径

1. **需求与题库 V3.0**：`docs/水果型人格测试_原始资料.md`（1488 行）。48 题，五级正向选项 5→1；V2.0 作废。
2. **16 型全量合并表（人格/水果/性格权威来源）**：`/Users/apple/Downloads/16型水果人格资料合并表.xlsx`
   - 字段：人格名称、水果昵称、水果人设、专属口头禅、代码编号/副标题、核心性格、心理动机、日常行为表现、内在冲突、优势特质、潜在弱点、关系风格、记忆总结
   - `暖心彩蛋标题/内容` 16 行全空 → **保留字段与占位，内容留空，不自行编写**
   - 专属口头禅以此表为准（与 `03_result` SVG 一致），角色总图上的旧口头禅作废
3. **三张官方匹配表（核心 3 / 辅助 3 / 综合 5）**：已在对话中给出，FRUIT_01–16 每型 11 题；逐条校验 0 冲突（核心来自 3 个不同维度，辅助全部来自轮空第 4 维度，综合不与本型核心/辅助重复，同型无重复）。**必须原样写入 `src/data/scoring-matrix.ts`**（当前该文件是自动生成的占位矩阵，禁止使用）。
4. **算分与判定**：`S = C×50% + A×30% + G×20%`；核心分母 15、辅助分母 15、综合分母 25；内部保留 4 位小数、展示 1 位小数；平分按 最终分 → 核心 → 辅助 → 综合 → **固定优先级 `FRUIT_01 → FRUIT_16`**；只输出一个主人格，不随机。
5. **结果页字段映射**（表字段 ≠ 页面文案，需附「表字段 → 页面展示」对照说明）：
   - 优势特质 → 关键词｜日常行为表现 → 行为画像｜内在冲突 → 性格共鸣｜记忆总结 → 底部金句｜专属口头禅 → 口头禅
   - 暖心彩蛋 → 留空占位
   - 结果页 SVG 上的「行动派特征 / 你身上的反差 / 给自己的小提醒 / 暖心彩蛋 / 底部金句」仅为视觉示例，文案不采信
6. **视觉定稿**：`assets/final-design/`
   - 纯净底版：`01_home.svg` / `02_quiz.svg` / `03_result.svg`（0 张内嵌水果，含虚线占位框与「替换水果素材」标注，开发时隐藏占位组 `07-fruit-characters`）
   - `_full.svg` 与 `*_3x.png` 内嵌了示例水果，**不可作为叠加底版**
   - 色值：`#FFF9F0` 暖米底、`#7350C8` 柔雾紫、`#FFD84F` 奶油黄、`#29243D` 正文；字体栈 `PingFang SC` 等
   - 尺寸与水果坐标：`design-spec.xlsx`（375×1140 CSS px，左上角原点）
   - **首页 9 只对位（已定稿，见 `docs/placement-preview.html`）**：中央＝带刺榴莲；右上＝甜软香蕉；左＝跃跃欲试牛油果；左上＝脑洞分叉佛手柑＋4 颗小星星；中左上＝快闪酸甜草莓；左下＝野生树莓；下中＝单飞荔枝（稍下移）；右下＝皱皮甜心百香果；右中＝自我催熟青芒（补位衔接香蕉与百香果）
   - 答题页 2 只：题干右下＝快闪酸甜草莓，底部左下＝跃跃欲试牛油果（先按视觉稿固定；「每题随机轮换」未最终确认）
   - 结果页 2 只：主视觉与底部装饰均＝本次测出的主人格
7. **角色素材**：`public/characters/` 16 张 768px 透明底、`public/avatars/` 16 张 320px 头像；1536px 原图在 `/Users/apple/Doubao/chats/2026-12-20/new-chat/水果人格IP/2026-12-20/`

## 前端还原进度（2026-12-27 深夜）

- 已按定档资料完成三页 UI 还原并替换旧猜测版 UI：`src/components/DesignCanvas.tsx`（375×1140 等比缩放容器 + 官方 SVG 背景/装饰层 + 安全区适配）、`Welcome.tsx`（首页 9 只对位）、`Quiz.tsx`（五级选项 + 进度条 + 2 只水果）、`Result.tsx`（动态主人格 + 字段映射 + 分享长图）、`src/App.tsx` 接入 `useTestState`。
- 数据校正：`src/data/personalities.ts` 16 条专属口头禅改为官方合并表口径，暖心彩蛋 16 条清空为占位；删除旧 `src/lib/scoring.ts`。
- 响应式实现：`<ResizeObserver>` 计算 `scale = min(可用宽度 / 375, 1)`，桌面端居中上限 1 倍；320/375/414/1280 宽实测 `scrollWidth === innerWidth`，画布等比缩放无失真，角色图 `object-fit: contain`。
- 实机验证：Chrome 无头 + CDP 多宽度截图对照，答题选中/上下题/漏答校验/结果计算均通过；`npm run build` 通过。
- 假设说明：答题页进度条按真实题号 `(currentIndex+1)/48` 填充（Q1 为 6.9px），未采用 SVG 中示意性的 58px；结果页上/下紫色胶囊分别承载 `corePersonality` 与 `piercingSummary`，四行信息为「关键词 / 行为画像 / 性格共鸣 / 暖心彩蛋（留空）」。

## 首页封面改版定稿（2026-12-29）

- 用户确认放弃原「9 只小散点」排布，改为 **6 只大尺寸呼吸感群像**（保留 375×1140 基准与正式版舒展版式：标题 48px / 130、副标题 18px / 202、CTA 738–772、开始按钮 835、页脚 952）。角色组合＝红毛丹、香蕉、牛油果、榴莲、**佛手柑**、树莓；左下角色由山竹换成佛手柑并按同样内收幅度（右移 40、下移 6）定在 `left:23, top:537, 185×185`，避免遮挡牛油果；另有淡粉圆与浅绿圆点软装饰。
- 已同步 `src/components/Welcome.tsx`（6 只坐标 + zIndex + 星芒）与 `src/index.css`（两个装饰色块），`npm run build` 通过；正式构建首页 375 宽截图与提案哈希完全一致（`11a1fa69…d157`）。
- 尚未决定：手机端是否放开 1 倍等比铺满；行为画像是否展示全部 4 条（目前前 2 条）。

## 开工前必做（工作区状态）

- 「OpenAI 前端开发规则」已补发（https://learn.chatgpt.com/docs/use-cases/frontend-designs）：以截图/设计说明为唯一事实来源，翻译到仓库现有设计系统与组件模式，桌面 + 移动响应式，用 Playwright 在真实浏览器多断点对照参考图迭代验证。与上述「375×1140 基准、等比自适应、不失真不横向溢出、适配安全区」的移动端硬要求同时生效。
- 流程约定：阶段完成后更新本 `PROGRESS.md`

## 后端定档（付费链接凭证，Workers + D1）

> 另一条线的 AI 解读后端尚未设计，不要混入本版。
>
> **后端进度（2026-12-29，详见后端仓库 `docs/phase-report-real.md` 与 `docs/owner-runbook.md`）**：真实 Cloudflare D1 Phase 1 验证 20/20、staging 端到端 44/44 通过（V-1 关闭）；staging 已部署 `https://fruit-pass-api-staging.littlecheng0824.workers.dev`（接口以 V1.3.2 第 7 章为准：`POST /api/status`、`POST /api/activate`、`POST /api/deduct`、`GET /api/result`；下方旧「三表/GET ?t=」描述已被 V1.3.2 取代）。production 待绑定 `.cn` 域名后部署。

- 业务：小红书卖链接，一单一链；支付与发货在小红书侧完成，H5 零支付节点
- 架构：Cloudflare Workers + D1（不用 KV：写入额度低且非强一致）；免费版起步，爆量再升 $5/月（账号级升级，不加服务器）
- 状态机：`unused` →首次打开→ `active`（服务端记 `first_open_at`，计 72h）→ 提交最后一题出结果扣 1 次（最多 3 次）→ 超时或用尽 `expired`；发货后 7 天未打开自动作废；回看已生成结果不扣次
- 扣次口径：打开/中途退出/回看不扣；提交最后一题进结果页扣 1；「再测一次」重新出结果扣 1；计时只信服务端
- 后端权威口径（用户 2026-12-28 确认）：`first_open_at`、已用次数、72h/7 天是否过期全部由服务端写入与判定，前端不传次数或时间；`/api/deduct` 在服务端事务内做条件更新（`status='active'` 且 `used_count<3`）并结合 `deduct_log` 唯一键防并发连点，前端传入的 `session_id`/`q_index` 仅作幂等键，不作计数依据
- 职责边界与算分归属（用户 2026-12-28 确认）：后端只管额度与时效（激活、计时、扣次、幂等），不解释结果、不记录页面停留等行为；算分由前端完成，扣次成功时前端把结果 `payload_json` + `fruit_code` 上报，后端同事务写入 `results` 并返回 `result_id`，供链接过期后凭 `result_id` 回看。同一链接不绑人，3 次额度与 72h 由拿到链接的人共享、先到先得；仅剩 1 次并发提交时，按 D1 事务执行顺序先到者成功、后到者返回次数用尽
- 三表：`tokens(token PK, order_id, created_at, first_open_at, used_count, status)`、`results(result_id PK, token, fruit_code, payload_json, created_at)`、`deduct_log(token, session_id, q_index, UNIQUE(token, session_id, q_index))` 幂等防连点；结果独立存储，链接过期后凭 `result_id` 仍可回看
- 四接口：`GET /api/activate?t=`、`POST /api/deduct`、`GET /api/result?result_id=`、`GET /api/status?t=`；Cron 每天清理过期 token
- 卡密池：预生成 200 个随机 token（`unused`）导入小红书自动发货工具；**一单一链已确认（2026-12-28）：每个订单发一条独立链接，订单之间不重叠**，无需发货工具额外做「独享卡密」保证
- 代码位置（2026-12-28 改定）：**后端单独新建一个 Git 仓库**，不放前端仓库的 `worker/`；`tokens`/接口从第一天带 `app_id` 通用化——同一测试卖多条链接只发不同 token，以后新增测试项目只需新增 `app_id`（及对应 CORS 白名单域名），后端不改代码。前端仓库只保留前端，通过 API 调用共用后端。**已立项（2026-12-28）**：私有仓库 `https://github.com/littlecheng0824-hash/fruit-pass-api.git`，本地目录 `/Users/apple/WorkBuddy AI/spaces/fruit-pass-api`，仅 `master` + `develop`（默认 `master`），初始提交 `a344ad7`（`.gitignore` 已排除明文卡密导出文件 `tokens-export-*.txt`）
- 域名：在阿里云/腾讯云买 `.cn`（~¥38–42/年，需实名），把 NS 托管到 Cloudflare 再绑自定义域名；`*.workers.dev` 中国大陆常打不开，卖链接必须绑自有域名
- 开工前待确认：~~① 独享卡密~~（已确认一单一链，关闭）、~~② `/api/deduct` 字段与算分归属~~（已确认前端算分、后端只存结果，关闭）；~~③ 发链/查账管理页~~（V1 不做，仅附本地 CLI）
- **V1.1 方案评审稿（2026-12-28，待审查、暂未写后端代码）**：`docs/backend-plan-v1.1.md`（V1 原稿保留作差异对照）。关键修订：POST 激活（GET 只读）、`delivered_at` + `batch_id` 与批量标记发货、服务端签发 `session_id` 作幂等键 + `payload_hash` 一致性校验、D1 `batch()` 条件更新 + `changes()` 守卫的原子扣次 SQL/TS、token 仅存 SHA-256 摘要与防泄露、16 型 `fruit_code` 与 payload 校验、app_id 库内归属、实时过期判定、本地 CLI 应急管理、15 条安全测试与 10 阶段任务拆分。文档第 0 节列 6 处 D1 能力/口径冲突及替代方案，第 9 节列 D1–D8 待拍板项（含 `fruit_code` 用 slug 还是 FRUIT_01–16、`delivered_at` 标记口径）。
- **口径优先级**：以上第 61/63/64 行为 V1 历史口径（`GET /api/activate`、前端传 `session_id/q_index`、`token` 明文 PK、四接口）；V1.1 已修订为 POST 激活、服务端签发会话、token 存 SHA-256；2026-12-28 第二轮审查后以 `docs/backend-plan-v1.2.md` 为准；**第三轮审查后一律以 `docs/backend-plan-v1.3.md` 为准**（修正扣次事务先 `results` 后 `deduct_log` 的外键顺序 + `classifyDbError` 精确分类；多人共享链接每次独立激活必建独立 session + `activation_request_id` 幂等；CORS 预检与 Origin↔app 双重校验；取消 apps 缓存禁用即时生效；CLI 禁明文 `--token`；组合外键归属约束；真实前端 payload 核对并修正 rate 0–100、41 条测试），旧版保留作差异对照。
- **明天新窗口开工入口（2026-12-29）**：私有仓库 `https://github.com/littlecheng0824-hash/fruit-pass-api.git`，本地 `/Users/apple/WorkBuddy AI/spaces/fruit-pass-api`（`develop`，凭证已在 macOS 钥匙串，push 免输）；完整方案在前端工作区 `docs/backend-plan-v1.1.md`。开工前仅需用户拍板 3 项：① 发货工具能否回报发货时刻（不能则按导入批次统一标 `delivered_at`）② 「7 天内未打开作废、打开后给 72h」是否认可 ③ `fruit_code` 用前端 16 个 `slug` 还是 `FRUIT_01–16`。

## 前端接入 staging 后端（2026-12-29 晚）

- 对接依据：后端工作区 `fruit-pass-api/docs/frontend-integration-staging.md`（权威方案 `backend-plan-v1.3.2.md`）；后端仓库 `https://github.com/littlecheng0824-hash/fruit-pass-api.git`。
- 配置：`API_BASE = https://fruit-pass-api-staging.littlecheng0824.workers.dev`、`app_id = fruit_v1`、`payload.schema_version = 1`；白名单 Origin 仅 `https://localhost:5173`、`https://127.0.0.1:5173`、`https://a.example.cn`，只认精确 `https://`。
- 本地 https：`vite.config.ts` 读取 `.certs/localhost-key.pem` + `.certs/localhost-cert.pem`（openssl 自签、SAN 含 `localhost`/`127.0.0.1`，`.gitignore` 已排除）；`npm run dev` 即启动 `https://localhost:5173`。自签证书首次访问需在浏览器点「高级 → 继续前往」；若要免警告可用 mkcert 替换同名证书。
- 新增文件：`src/lib/api.ts`（四接口、错误码中文文案、payload v1 构造、token 读取/清地址栏、128-bit `activation_request_id`）、`src/lib/canonicalJson.ts`（与后端 V-4 逐字节一致）、`src/hooks/usePassFlow.ts`（凭证状态机）。
- 修改文件：`src/App.tsx`、`src/components/Welcome.tsx`、`Quiz.tsx`、`Result.tsx`、`src/index.css`、`vite.config.ts`、`.gitignore`。
- 红线落实：token 只存内存 ref，仅在 `POST /api/status`、`POST /api/activate` 的 body 出现；`/api/activate` 成功后 `history.replaceState` 清 `?t=`；前端日志/埋点无 token 明文；`credentials: 'omit'` + `cache: 'no-store'`。
- 数据校验：16 型 `Personality` 20 字段与后端 strict schema 完全一致，长度/禁则/色值 0 错误，单条 payload 约 1.7KB；`canonicalJson` + SHA-256 4 组固定向量全部 PASS。
- 浏览器联调（`https://localhost:5173` + staging 真实 D1，Chrome headless CDP）：
  - status → activate → 48 题自动跳 → deduct → 结果页 → 刷新凭 `result_id` 回看 → 再测一次换新 `activation_request_id`/`session_id` → 3 次用尽提示「本链接 3 次机会已用完」，全部通过。
  - 第 4 次激活后端返回 `410 EXPIRED`；前端查询 status 确认 `used_count >= 3` 后按用尽文案展示，且激活失败不清旧 `result_id`（刷新仍可回看）。
  - 安全自查：20 条请求 `tokenInUrlCount=0`、`queryTCount=0`、token 仅出现在 `/api/status` 与 `/api/activate` 的 POST body、控制台无 token 明文、无 JS 异常。
- 行为说明：无 `?t=` 时保持纯本地演示模式；激活并清地址栏后若刷新页面，内存 token 丢失，刷新结果页仍可凭 `result_id` 回看，但此时点「再测一次」会提示「请重新打开测试链接后再测一次」（需重新带 `?t=` 打开原链接才能换新 session）。
- 待办：绑定自有 `.cn` 域名后改 `API_BASE` 并把新前端域名发后端加白名单；QA 分发与公网预览待域名就绪；题库重复（1/3/10、25/26、31/32、44/45）仍待产品决定；未提交改动尚未 push。

### 公网分享链接（2026-12-29 晚，已发布并加白名单）

- 已用「发布为应用」把 `dist/` 发布为公网静态站点：`https://wbapp-0bma1bycjqiu78v3d3yy8r.app.workbuddy.cc/?sharecode=PQF2CUO6JH`（不连同一 WiFi 也可访问；`?sharecode=` 是平台访问凭证，缺了会 403）。
- 已通过后端 CLI `apps:origins --app-id fruit_v1 --add <该 Origin> --target staging` 将其加入白名单；CORS 预检实测 `204` + `Access-Control-Allow-Origin` 正确。
- 修复 `clearTokenFromUrl()`：只删 `t` 参数、保留 `sharecode` 等其他 query（否则激活后刷新会 403）；提交 `032a093`。
- 浏览器实测公网链接完整流程：status → activate（地址栏仅删 `t`、保留 `sharecode`）→ 48 题 → deduct → 结果页 → 刷新凭 `result_id` 回看；token 仅在 POST body、控制台无明文。
- 剩余网络限制：staging API 仍为 `*.workers.dev`（大陆直连不通），手机端需代理才能跑 token 流程；明天绑自有 `.cn` 域名后把 `API_BASE` 切过去即可全端直连。测试 token 批次 `fe-demo1` 已重置回未使用。

### 20:35 收工状态（用户去吃饭，暂停）

- 用户反馈公网链接一直「正在校验链接」点不进去 → 根因是浏览器到 staging API 的请求挂起且前端无超时兜底。已给 `src/lib/api.ts` 的 `request()` 加 `AbortController` 12s 超时，文案改为「连接服务超时，请确认网络代理已开启后重试」，提交 `ea685c8`。
- 同步公网时第一次发布失败（`SITES_SANDBOX_UNAVAILABLE`，发布环境连接中断），用户要求重发后第二次成功，但**链接变更**：
  - 新地址（以后使用）：`https://3000-zco3uegfy6kecrpj5kttcjdgwbsnyytjt6yyiagx.ap-johorbahru.agentos-app.space/`（无 sharecode）
  - 旧地址 `https://wbapp-0bma1bycjqiu78v3d3yy8r.app.workbuddy.cc/?sharecode=PQF2CUO6JH` 仍能打开但不再更新，不可恢复；若需保住旧地址只能从应用列表重建应用
  - 新域名已加 staging 白名单，CORS 预检 `204` + ACAO 正确；页面已确认是含 12s 超时修复的新版 `index-Z-pO-inG.js`
  - 本次发布未同步云端记录，应用列表可能暂时看不到，再发一次通常恢复
- 最新测试链接（token 3 次全新）：`https://3000-zco3uegfy6kecrpj5kttcjdgwbsnyytjt6yyiagx.ap-johorbahru.agentos-app.space/?t=-D2euRxHQAmUA3EUia2npA`
- 与用户对齐的认知：手机在同 WiFi 下也不能自动连后端，须在手机 WiFi 手动设代理指向电脑 `192.168.1.4:7890` 且电脑代理软件开「允许局域网连接」；不走代理则停留「正在校验链接」。不带 token 打开新公网链接，手机任意网络可直接玩纯前端三页。
- 本地 `develop` HEAD `ea685c8`（另有 `934a152` revert 局域网配置、`032a093` 保留 sharecode、`8aaeed8` gitignore），**均未 push**；本地 vite https 服务仍监听 `127.0.0.1:5173`。
- 明天待办：申请 `.cn` 域名 → 后端绑自有 API 域名 → 前端改 `API_BASE` 并把新前端域名加白名单 → 手机全端直连复验；QA 分发；题库重复（1/3/10、25/26、31/32、44/45）等产品决定。

## 测试窗口：第 1 轮验收测试完成（2027-01-01）

- 新增 `ACCEPTANCE.md`（验收基准，依据 Vibe Coding 规范 V1.0）与 `TEST-REPORT.md`（测试记录）。测试范围：后端接口真实调用 + 前端真实浏览器全链路，环境为正式域 `lilorange.cn` / `api.lilorange.cn`。
- 结论：**后端 T01–T19 通过（0 阻断问题）**；T12 并发防超卖实测「额度仅剩 1、6 路并发 → 恰好 1 路成功」；前端全链路/刷新回看/再测一次/演示模式/响应式 320–1280 全通过；算分结果与本地 evaluateAnswers 独立核对一致；平分判定触发 priority 级且逻辑正确。
- **待产品拍板 Q1**：`src/data/scoring-matrix.ts` 的 `FIXED_PRIORITY` 与官方合并表「编号 01→16」顺序不一致（全维度平分时可能违反「FRUIT_01→16」定档规则；实测案例结果恰好相同）。位置 `scoring-matrix.ts` 第 327 行起。
- 测试数据已清理：token#2/#3 重置回 `unused/0/max_uses=1000` 并写 config_audit；token#1 未触碰。**开卖前必须 `tokens:revoke --batch qa-prod-1230 --target production`**。
- 观察项：用尽 token 的 status `expires_at:null`；限流为单实例近似（V-3），320 连发未触发 429，均记录在 TEST-REPORT.md。

## 本机环境与 Git 配置（保留）

- macOS；Git 2.39.2；VS Code 已装；`.gitignore` 已忽略 `.DS_Store`、`.env*`、`node_modules/`、`dist/`、`build/`、`.workbuddy-ai/`、`.certs/`
- `credential.helper = osxkeychain`；`code` 不在 PATH；`gh` 未安装；SSH key 未生成（HTTPS 凭证已够用）
- 分支策略图：`BRANCHING_WORKFLOW.html`

## 自有域名与 production 全链路上线（2026-12-30）

- 域名 `lilorange.cn` 已在阿里云 ¥30/首年注册（信息模板实名 + 关禁止更新锁 + NS 改 `courtney.ns.cloudflare.com` / `keanu.ns.cloudflare.com`，CF 已 Active）。
- 后端（`fruit-pass-api` 仓库）：`wrangler.toml` `[env.production]` 加 `routes = [{ pattern = "api.lilorange.cn", custom_domain = true }]`；`npx wrangler deploy --env production`（版本 `a9e870e3-7e0b-4e93-87c0-64f15cb605c4`），`https://api.lilorange.cn/__health` 200。production D1 建 app `fruit_v1`（slug `fruit`，origins `["https://lilorange.cn"]`，16 个水果 slug，schema_version 1）。
- 前端：本地 `src/lib/api.ts` 的 `API_BASE` 改为 `https://api.lilorange.cn`，`npm run build` 通过；部署 `dist/` 到 Cloudflare Pages 项目 `fruit-pass-h5`（部署 `289280f7.fruit-pass-h5.pages.dev`，35 文件），通过 CF API 绑定根域 `lilorange.cn`（Pages 域状态 active）。根域 CNAME 由用户在 CF 控制台手填（`@` → `fruit-pass-h5.pages.dev`，橙色云；本机 OAuth 凭证无 DNS 写权限）。
- 生产端到端验证：CORS 预检 204 + ACAO `https://lilorange.cn`；`POST /api/status` → `POST /api/activate` → `POST /api/deduct` → `GET /api/result` 全通（result_id `fruit_ElJFg0azivRf4RItfuSAww`，used_count 1 / remaining 2）。QA 批次 `qa-prod-1230` 3 条已导入并标记发货，明文在 `~/fruit-pass-tokens/tokens-export-qa-prod-1230.txt`（0600），第 1 条已测、第 2/3 条全新。
- 待办：QA 分发（手机直连体验复验）、正式卡密批次生成（此前计划 200 条）、前端/后端两处改动尚未 commit/push；题库重复（1/3/10、25/26、31/32、44/45）仍待产品决定。

### 结果页视觉修复与正式域同步（2026-12-30 晚）
- 用户手机实测反馈 3 点：① 副标题小字压主视觉水果且没美感；② 关键词/行为画像/性格共鸣/暖心彩蛋右侧文字对齐混乱、字号太小；③ 底部「3 次机会已用完」遮挡左下角小图标。
- 修复（`src/index.css`、`src/components/Result.tsx`，提交 `aeb16a7`、`1e5117c`）：
  - 副标题移至名称胶囊下方右侧 `left:194 top:264 width:152`，12px/19px 柔紫，避让主视觉、右上星星与中间星星，单行不孤字。
  - 四行信息改为 flex 垂直居中对齐，正文 10→12px、标签 13→14px，行高 64、ROW_TOPS `[558,632,706,780]`；16 型 `warmEgg` 全为空占位，隐藏空行并让 quote-pill 动态上移至 792（有内容时 866）。
  - 底部 `.toast` 改为中右 `left:92 width:196` 白底紫边小胶囊，避开左下角小水果。
- 部署要点：Cloudflare Pages `fruit-pass-h5` 的 Production 槽位绑定 `master` 分支（不是 develop/production），需 `wrangler pages deploy dist --project-name fruit-pass-h5 --branch master`；wrangler OAuth 走代理会报 token 刷新失败，须 `env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY` 绕过代理。已验证 `https://lilorange.cn/` 资源 hash 更新且浏览器完整答题结果页布局正确。

### 对接后端 0002 动态额度（2026-12-31 晚）
- 背景：后端 19:31 排查「QA 用生产链接只有 3 次」→ production 应用 0002 迁移并部署（`7fd5bdde`），`qa-prod-1230` 3 条重置为 `max_uses=1000`；`status`/`activate`/`deduct` 均新增 `max_uses` 字段，文档要求前端不要写死次数。
- 前端改动（`src/lib/api.ts`、`src/hooks/usePassFlow.ts`，提交 `927c246`，已部署正式域）：三个响应类型加 `max_uses`；`QUOTA_EXHAUSTED` 用中性文案「本链接的使用次数已用完」（错误体不含 max_uses）；`statusNotice` 与 `activationErrorMessage` 改为按 `used_count >= max_uses` 判定并动态显示「本链接 N 次机会已用完」。
- 生产 QA 链接浏览器全链路复验通过：status → activate（地址栏清 `t`）→ 48 题 → deduct → 结果页 → 刷新凭 `result_id` 回看；6 条请求中 token 仅出现在 status/activate 的 POST body、控制台无明文。
- 待办：首页「一屏可见开始按钮」提案（已出对照截图）待用户拍板后落地；开卖前后端作废 `qa-prod-1230` 批次；题库重复仍待产品决定。

## 后端测试链接额度 3 → 1000（2026-12-30 晚）

- 需求：用户要求预发布测试环境链接可测 1000 次（原 3 次用完就要重置）。实现方式：**按 token 配置额度**，不是改产品规则——`migrations/0002_quota_override.sql` 新增 `tokens.max_uses`（默认 3、范围 1~1000，`CHECK used_count <= max_uses`），重建 `tokens`/`deduct_log` 把 CHECK 上限放宽到 1000；`token-state/activate/status/deduct/cron/CLI` 全部按 `max_uses` 计算；`status`/`activate`/`deduct` 响应新增 `max_uses` 字段，`remaining = max_uses - used_count`。
- 安全边界：**正式 production 仍固定 3 次**（CLI 在 `--target production` 拒绝 `--quota > 3`，DB 默认 3）；72h 规则对所有 token 不变；1000 次只在 staging 测试库。
- staging：已应用 0002 迁移（116 tokens 保留、`PRAGMA foreign_key_check` 空）、部署 Worker 版本 `8b6a5c0d-0783-4c75-8cf7-38b078fa1884`；`qa-demo1`(5)、`fe-demo1`(3)、`tmy8layil`(2)、`tmy8lbk7k`(2) 共 12 条已设 `max_uses=1000`。`staging:mint` 默认额度改为 1000（`--quota` 可调）；`staging:reset-token` 保留原额度并支持 `--quota`。
- 验证：单测 49/49；本地集成 48/48 + 1 skipped（新增 Q1000-CLI / Q1000-STATUS / Q1000-DEDUCT：`--quota 1000` 落库、连续 5 次扣次成功 remaining 995 且状态仍 active）；staging 真实链接 `status` 返回 `max_uses:1000, remaining:1000`，新链接 5 次扣次 200/remaining 995；`staging-demo` 15/15 通过（默认 3 次的正式规则路径未被破坏）。
- 重要部署顺序：production D1 目前只有 `0001`、线上仍是旧 Worker 代码；**下次部署 production 前必须先 `npm run db:migrate:prod` 应用 0002，再 `wrangler deploy --env production`**，否则新代码查 `max_uses` 会报错。
- 前端提醒：`src/hooks/usePassFlow.ts`、`src/lib/api.ts` 仍写死「3 次机会已用完」文案（不影响 staging 1000 次测试；实际用尽时提示会写成 3 次），前端文档已要求按 `remaining`/`max_uses` 动态，待前端窗口顺手改。
- 后端提交 `84ff0d8`（develop 已 push）；文档同步 `fruit-pass-api/README.md`、`HANDOFF.md`、`docs/frontend-integration-staging.md`、`docs/owner-runbook.md`、`docs/manual-check-staging.md`。

## QA 测试链接“还是 3 次失效”排查与修复（2026-12-31 晚）

- 原因：QA 测的是 `https://lilorange.cn/?t=...` 的 3 条链接（batch `qa-prod-1230`，12-30 17:58 生成，存在 **production** D1），前端 `src/lib/api.ts` 硬编码 `API_BASE='https://api.lilorange.cn'`；production 当时仍是旧 Worker 代码 + 仅 `0001` 迁移，固定 3 次。前一天改成 1000 的是 staging 库的 `qa-demo1`/`fe-demo1` 等（链接是 `localhost:5173`），所以正式域名链接没生效。
- 处理：先 `wrangler d1 export` 备份 production 到 `~/fruit-pass-tokens/backup/prod-before-0002-20261231.sql`（0600）；`db:migrate:prod` 应用 `0002_quota_override.sql`；`wrangler deploy --env production` 部署新代码，版本 `7fd5bdde-84a8-4106-866c-dc148f5ab9f4`；把 `qa-prod-1230` 3 条清空测试数据、重置为 `unused/0`、`max_uses=1000`（写 `config_audit`）。
- 验证：3 条 `status` 均 `max_uses:1000, remaining:1000, status:unused`；token#1 连续扣 5 次全部 200（used 1→5、remaining 995、状态 active），之后重置回 0；默认 3 次规则未变（新批次默认 `max_uses=3`，CLI `--target production` 拒绝 `--quota>3`）。
- 提醒：`qa-prod-1230` 3 条是正式库里的测试链接，**开卖前必须作废**：`node dist/cli.mjs tokens:revoke --batch qa-prod-1230 --target production` 并清理测试数据。明文在 `~/fruit-pass-tokens/tokens-export-qa-prod-1230.txt`（0600）。
- 文档：`fruit-pass-api/README.md`、`HANDOFF.md`、`docs/owner-runbook.md`、`docs/frontend-integration-staging.md` 已同步。
