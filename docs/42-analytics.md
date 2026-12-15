# 42 · 匿名访问统计（M15-1）

> 状态：**已上线（2026-12-15 迁移已应用到云端 + 代码已合入）**；首次真实数据要等域名生效、笔记发出之后才有。
> 关联：方案见 [docs/34](34-phase4-plan.md) M15-1 / M15-5 / M16-5；隐私文案见 `src/app/privacy/page.tsx`「匿名访问统计」；迁移见 `supabase/migrations/0006_analytics.sql`。

---

## 1. 目标：只回答四个问题

设计时先写死口径，再写代码——避免「先埋一堆再说」，最后没人知道哪个数能信。

| # | 问题 | 指标 | 定义（窗口内） |
|---|---|---|---|
| 1 | 本周多少人 | `visitors` | 出现过**任意**事件的匿名 `anon_id` 去重数 |
| 2 | 多少人试记 | `trial` | 有 `workout_logged` 事件的匿名 `anon_id` 数（新建过 ≥1 条训练记录） |
| 3 | 多少人登录 | `login` | 有 `login` 事件的匿名 `anon_id` 数 |
| 4 | 多少人记了第二次 | `second` | `workout_logged` 事件 ≥2 次 **或** 事件里的 `total` ≥2 的匿名 `anon_id` 数 |

「本周」不写死：报告脚本用 `--since` 指定窗口起点（按北京时间当天 0 点算），例如周一跑 `--since <周一日期>`。
不内置「周」计算，是为了避免周一/周日、UTC/北京时间两种边界各算各的；口径写在命令里，台账里连命令一起记。

**归因**（回答 M16-5「哪条笔记带来多少访问、多少人试记」）：
每个匿名 id 取窗口内**最近一次**带 `utm_campaign` 的事件来分桶；从未带过 campaign 的进 `(direct)`；重复出现按 visitor 去重。
归因发生在读的时候（RPC 里 `left join lateral`），不落冗余列，所以 UTM 覆盖规则改了也不用回填历史数据。

## 2. 为什么自建而不接 Umami / Plausible / Vercel Analytics

| 方案 | 结论 | 原因 |
|---|---|---|
| 第三方托管分析（GA / Plausible Cloud / Umami Cloud） | ❌ | 违反「不引第三方脚本」与外链预算（docs/34 M15-1、budgets.json `externalScriptMax=0`），隐私页的承诺也得加上第三方数据处理方 |
| 自托管 Umami / Plausible | ❌（本阶段） | 要多维护一个服务 + 一个数据库/域名；当前站点只有 Supabase 一个外部依赖，没必要为 4 个数字再加一个系统 |
| Vercel 自带分析 | ❌ | 需要开付费套餐 / 用它的脚本与数据面板，且锁定平台；不符合「不引外链脚本」 |
| **第一方：`/api/track` → Supabase 表 + RPC 汇总** | ✅ | 零外链、零新服务；复用现成 Supabase 与 anon key；数据在自己手里；表只有 `analytics_events` 一张、写入只开 INSERT |

代价（明说）：
- 没有现成看板，看数跑 `npm run analytics:report`；好处是数据口径可版本化、可直接贴进台账；
- 不做 referrer / 设备 / 地理位置 / 停留时长统计——那些都要更多采集，违背「最小够用」；
- 不识别爬虫/自己反复刷新：早期数字里会混入本鱼自测与零散机器人，**趋势比绝对值可信**（见 §7）。

## 3. 事件与字段

表：`public.analytics_events`（`supabase/migrations/0006_analytics.sql`）。

| 事件 | 触发点 | 附带 `path` | 附带 `utm_*` | `meta` |
|---|---|---|---|---|
| `page_view` | 每次路由变化（根布局 `<AnalyticsBeacon />`，含首次落地） | 当前路径（不含 query/hash） | 落地页 URL 的 `utm_source/medium/campaign`（或 30 天内本地记住的） | `{}` |
| `workout_logged` | 新建训练**成功**后（`WorkoutForm` 的 create 分支；编辑不记） | `/journal/new` | 同上（归因看用户从哪篇笔记来） | `{ total }` = 含这条在内共几条**真实**记录（`isDemoId` 过滤示例数据） |
| `login` | ① 验证码 / 密码登录成功（客户端）；② 魔法链接回调成功（服务端 `/auth/callback`） | `/login` | 同上 | `{}` |

**负载示例**（`POST /api/track`，同源）：

```json
{ "event": "workout_logged", "anonId": "anon_9f2c1a7be4d05a31", "path": "/journal/new",
  "utm": { "source": "xiaohongshu", "medium": "social", "campaign": "xhs-01-jiqie" },
  "meta": { "total": 2 } }
```

**绝不采集**：IP、设备指纹/User-Agent、邮箱、姓名、训练内容（动作/重量/组数/日期）、饮食、身体指标、备注、页面滚动/点击热区。
路径里的 query 串会被丢弃（`normalizePath`），避免 `?email=` 之类的值被顺手记下来。

**匿名 id**：`anon_` + 16 位十六进制（`crypto.getRandomValues`），首次访问生成。
存两处：`localStorage["exercise.aid.v1"]`（客户端事件用）与 cookie `exercise_aid`（`/auth/callback` 服务端跳转读得到）。
无 cookie 时（换设备点魔法链接）回调生成一次性 `srv_` id，只让这次登录被数到，不关联任何身份。
清掉这两项 = 之后的事件与之前彻底断开；旧事件仍以旧匿名 id 计数（不可逆匿名，不含身份）。

**UTM**：落地 URL 带 `utm_*` → 写 `localStorage["exercise.utm.v1"]`（`ts` 30 天过期）；新 URL 的 utm 覆盖旧的；窗口内按最近一次带 campaign 的事件归因。
约定（docs/41 §4.2）：`utm_source=xiaohongshu`、`utm_medium=social`、`utm_campaign=xhs-<篇号>-<短横线拼音>`（如 `xhs-01-jiqie`、`xhs-02-xiongji`、`xhs-03-rizhi`）。

## 4. 链路

```
浏览器                         同源服务端                       Supabase
──────                         ──────────                       ────────
AnalyticsBeacon (page_view) ─┐
WorkoutForm   (workout_logged)├─ POST /api/track ──┐
LoginForm     (login)        ─┘                    │
                                                   ├─ 校验白名单 ── INSERT analytics_events（anon key，只 INSERT）
/auth/callback (login，服务端) ── ingest ──────────┘                     │
                                                                         │
npm run analytics:report ── POST /rest/v1/rpc/analytics_summary ── 汇总（security definer）
```

- 客户端发 `/api/track` 用 `sendBeacon`（页面切走也能发），失败回退 `fetch keepalive`；同源，无 CORS 预检。
- `/api/track` **永不返回 5xx**：合法事件回 `204`（写没写进去不告诉客户端）；字段不合法回 `400`。
- `/api/track` 用 anon key 写库；表 `revoke all` 后只 `grant insert`，**没有 SELECT/UPDATE/DELETE 权限也没有对应策略**——anon key 是公开的也没关系，读不到任何明细。
- 汇总 RPC `analytics_summary(p_since timestamptz default null)` 是 `security definer`、`stable`、`set search_path = public`，只 `grant execute ... to anon, authenticated`；返回里**只有计数**，没有任何明细行/匿名 id。

## 5. 隐私边界与开关

与 `src/app/privacy/page.tsx`「匿名访问统计（2026-12-15 起）」逐条对应；改采集范围先改隐私页与测试。

| 开关 | 行为 |
|---|---|
| `NEXT_PUBLIC_ANALYTICS=off`（构建时内联） | 整站不发任何事件（客户端 `analyticsEnabled()` 直接 false；`/api/track` 仍可收但没人发） |
| `NEXT_PUBLIC_ANALYTICS=on`（构建时内联） | 让 `localhost` 也发：只给本机联调/自测用；**生产构建不要带** |
| 默认（不设） | 正式域名发；`localhost` / `127.0.0.1` / `[::1]` 不发（e2e、本地开发不污染统计） |
| 浏览器 DNT | `navigator.doNotTrack === "1"` 或 `"yes"` 时不发 |
| `NEXT_PUBLIC_VERCEL_ENV=preview` | 预览部署不发，避免和正式站混 |
| 清 `exercise.aid.v1` + `exercise_aid` | 断开后续所有关联 |
| 数据保留 | 当前无自动清理；量级预计每月几千行，后续需要时再加按 `created_at` 清理（见 docs/17） |

> 没做的事：不做 Cookie 同意横幅——因为不采集个人信息、无第三方、最小化采集，且 DNT 生效、可一键清 id；若未来加任何广告/第三方或用户属性，再评估是否要先要同意。

## 6. 上线清单与操作

- [x] 迁移 `supabase/migrations/0006_analytics.sql` 应用到云端（2026-12-15，经 Supabase Management API 执行）
- [x] 自检 SQL：`supabase/verify-analytics.sql`（表/RLS/策略/函数/汇总各一段；可在 SQL Editor 粘贴自跑）
- [x] 告警/回退：若统计出问题，客户端/接口失败都是静默降级（不写库、不影响业务）；需要彻底关掉就设 `NEXT_PUBLIC_ANALYTICS=off` 重部署；`0006` 回滚：`drop function public.analytics_summary(timestamptz); drop table public.analytics_events;`
- [x] 报告脚本：`npm run analytics:report -- --since 2026-12-15`（原始 JSON 加 `--json`）
- [ ] 域名生效 + 笔记发出后：第一周每天/隔天跑一次，把输出贴进 docs/41 §4.1 台账「数据」列
- [ ] 发笔记当天确认：那条笔记的 `utm_campaign`（`xhs-01-jiqie` 等）已写进评论区链接（docs/41 §4.2）

**手工验证一次（已做，2026-12-15）**：

1. 迁移应用后，用 anon key 走 REST 实测：`page_view` / `workout_logged` / `login` 插入均 `201`；非法 `event` 被 RLS 拒 `401`；`GET /rest/v1/analytics_events` 被拒 `401 permission denied`；RPC 返回 `visitors/trial/login/second/events/by_campaign` 与手工核对一致；测试行已清空。
2. 单元测试：`tests/unit/analytics.test.ts`（26 条）+ `tests/unit/privacy.test.ts`（11 条）全绿；全量 `npm run verify` 67 个文件 / 731 条通过。
3. 生产构建后手工打 `POST /api/track`：合法 `page_view`（带 `utm_campaign=xhs-01-jiqie`）`204`，`analytics:report --since 2026-12-15` 显示访客 1、归因到 `xhs-01-jiqie`；非法事件 / 坏 JSON 均 `400`；`GET` 405；测试行已清理（`remaining=0`）。
4. 浏览器 e2e：新增 `tests/e2e/analytics.spec.ts` 3 条（本机默认不发且不写匿名 id、坏输入 400/405、隐私页在浏览器里可见）；与 `legal` / `smoke` / `journal-nav` / `progress-weekly` / `a11y` 共 24 条回归全绿；`npm run check:budget`：外链脚本 0、最大路由 224.6 kB（≤240 kB）。

## 7. 局限与下一步

- **不是唯一真实用户数**：没有登录/账号体系前，「匿名 id」会因为清缓存、隐私模式、换浏览器而重复计数；「访客 ≠ 人」。对外只讲「访问量/试记数」，不讲「用户数」（与 docs/35 口径一致）。
- **二记指标**：`second` 取「≥2 条记录或 total≥2」的并集；若用户先删后建、或从多设备操作，可能偏高/偏低——用于看方向，不用于对账。
- **不自动按 UTM 区分笔记的跨设备**：同一台设备点 A 篇留下 UTM，隔天点 B 篇会以 B 为准（最后一次归因，更符合「这条笔记带来的这次转化」）。要看严格首触归因，再看是否值得改。
- **无看板**：需要更直观时先做只读小页（`/admin` 或本地脚本输出 HTML），不急着做——目前每篇笔记就几行数。
- **后续可加（等有需要）**：① 简单看板（读 RPC 的静态页，需管理员鉴权或本地生成）；② `created_at` 保留策略 + 定期清理；③ 笔记数据回填表（已有人在 docs/41 §4.1）；④ 若做支付/订阅再扩展事件时，同步更新本文件、隐私页与 `tests/unit/analytics.test.ts`。
