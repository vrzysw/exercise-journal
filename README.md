# EXERCISE · 健身知识库

> 先读懂身体，再动。给健身新手的「先查后练」工具：440 条知识条目、60 块肌肉 3D 图谱、免注册就能记的训练日志。

**在线体验**：<https://www.exercise-journal.com> · 宣传介绍页 `/promo` · 这是什么 `/about`（旧地址 `exercise-journal.vercel.app` 仍可访问）

| 3D 肌肉图谱 | 记一笔 | 训练进度 |
|---|---|---|
| ![胸大肌 3D 定位](public/about/muscles.png) | ![记一笔](public/about/journal.png) | ![训练进度](public/about/progress.png) |

**产品名口径（M12-6）**：产品名 `EXERCISE`，全称 `EXERCISE · 健身知识库`；`健身日志` 只作模块名（04 模块），不再当产品名；页面标题后缀统一 `· EXERCISE`；**对外域名 `https://www.exercise-journal.com`**（2026-12-17 起；旧 `exercise-journal.vercel.app` 保留）。命名表、传播素材与渠道文案见 [docs/39-press-kit.md](docs/39-press-kit.md)。

## 这是什么

四大模块：**人体肌肉**（60 块肌肉、可旋转 3D 图谱、起止点与神经支配）、**健身器械**（40 台器械的调节步骤、目标肌群与替代）、**训练动作**（120 个动作的模式 × 平面、要点与安全）、**健身用餐**（200 条 USDA 食物 + 20 组餐食）；再加 **健身日志**（训练 / 饮食 / 体重 / 计划，免注册本机模式，登录可选同步，随时导出 JSON）。

下面是开发向说明（技术栈、命令、数据来源、进度）。

## 技术栈

- Next.js 15（App Router）+ TypeScript + Tailwind CSS 3
- 数据：静态 mock（知识库）+ localStorage（日志），无真实后端
- 包管理：**npm**（本机未装 pnpm，第 1 步决策 5.1）。若团队统一 pnpm，
  现在切换成本为零：删 `node_modules` 与 `package-lock.json` 后 `pnpm i`。

## 命令

```bash
npm install
npm run dev        # http://localhost:3000
npm run build
npm run typecheck
npm run lint          # ESLint：除常规规则外，还守三层抗震的边界（见下）
npm run test          # 单测（vitest）：折算/合计/汇总/选择器/本地存储
npm run test:watch    # 边改边跑
npm run test:e2e      # e2e（Playwright + Edge）：自动 build、起 3100、跑 3 条冒烟
npm run check:data    # 数据体检：悬空外键 / 重复 id / 孤儿实体 / fitFor 与数字是否打架
                      #            + 营养数据是否都能追溯到 USDA FDC 条目
                      #            + 解剖字段「有出处」或「起止点/神经支配全 null」
                      #            + 动作要点 ≥3 条
npm run check:data -- --strict   # 连 WARN 也当失败（CI/发布前用）
npm run verify        # 不带构建的全套校验：lint → typecheck → check:data → test
npm run audit:links   # 死链与控制台报错（会真的打开浏览器爬一遍）
npm run audit:layout  # 视觉校验：12 路由 × 3 视口，报横向溢出并出图到 .shots/
npm run shots         # 三档截图 + 画廊：8 页面 × 390/768/1440，首屏+整页，产出可切换视口的 index.html
npm run shots:about   # /about 用的三张真实页面图 → public/about/（先跑 build + start 3100）
npm run shots:press   # 传播素材包：8 张截图 + 15s 竖屏录屏 → public/press/（见 docs/39）
npm run shots:xhs     # 小红书配图：3 篇 × 5 张 3:4 知识卡 → public/press/xhs/（见 docs/41；先跑 shots:about）
npm run smoke:live    # 线上冒烟：12 个公开页 + /api/health + 根域 308（默认探测 https://www.exercise-journal.com）
npm run smoke:live -- --base http://127.0.0.1:3100   # 测本地；--expect-build <sha7> 另核线上构建号
npm run auth:state    # 手工登录一次并存下会话，给 tests/e2e/cloud.spec.ts 复用（不跑则该用例自动 skip；用法见 docs/15 §4.5）
npm run test:e2e:cloud  # 先自检登录态（过期会直接告诉你「重跑 auth:state」），再跑两条真会话用例
npm run bench:password  # 把压测账号口令写进 .env.bench.local（隐藏输入，写回后立即验登录）
npm run bench:seed      # 灌 bench-* 压测数据；--count 1000 --yes 才真写
npm run bench:load      # 8 个压测场景（S1–S8）；写场景要加 --write
npm run bench:clean     # 按 bench-* 前缀清空压测数据；--yes 才真删
```

**提交前跑一条就行**：`npm run precommit`（= `verify` → `build`，即 `lint` → `typecheck` → `check:data` → `test` → `build`）。
（`test:e2e` 要完整构建 + 起服务，一次约 20 秒，所以**不进 precommit**，提交前手动跑一次或交给 CI。）
（`build` 目前约 2 秒，串进来成本很低，但它是唯一能抓到 RSC 边界 / 路由约束这类 lint 抓不到的问题的一步。）

**运维与稳定性**：线上 `https://www.exercise-journal.com`，健康检查 `/api/health`（版本 + 构建号）；SLO 与监控口径见 [docs/37-slo.md](docs/37-slo.md)；发布 / 回滚 / 备份 / 恢复演练与交接清单见 [docs/44-ops-handover.md](docs/44-ops-handover.md)；用户待办见 [docs/43-user-checklist.md](docs/43-user-checklist.md)。外部巡检 = GitHub Actions `smoke-live.yml` 每 30 分钟；自动备份 = `backup.yml` 每日 03:00 UTC。

`check:data` 分两级：**ERROR** 是自相矛盾或违反内容铁律（悬空引用、重复 id、标了未校对却写了起止点……），
一定 exit 1；**WARN** 是可能漏填、也可能是合理取舍（孤儿肌肉、标了已校对但三项全空），
默认只打印不拦提交，`--strict` 时才升级成失败。


两个 audit 脚本认 `BASE_URL` 环境变量，可以对着生产构建跑（`npm run build` 后
`$env:PORT=3100; npm start`，再 `$env:BASE_URL="http://localhost:3100"`）。
`npm run shots` 也一样（同样要 `build` + `start` 先行），它补的是 `audit:layout` 查不出的那一类：
**颜色、遮挡、"字还在不在"**——M1-5 收工的橙底橙字 bug 就是它抓到的。
完整验收矩阵、数字总账、以及**"想改什么该动哪个文件"的索引**见
[docs/08-acceptance.md](docs/08-acceptance.md)。

### 营养数据从哪来

`src/data/mock/foods.ts` 的每一条都带 USDA FoodData Central 的 `fdcId` 与官方英文条目名，
**没有一条是手填估的**。重新生成步骤：

```bash
# 1) 下载官方批量数据集（约 6MB，解压后 food_nutrient.csv 约 35MB），放到 .cache/sr_legacy/
#    https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
# 2) 抽取（会先打印全部候选条目供人工确认，避免匹到"熟制/冷冻/其他产地"的同名项）
node scripts/usda-csv.mjs --write      # → docs/usda-report.json
```

为什么不用 FDC 的 HTTP API：`DEMO_KEY` 实测约 10 次/小时就 429，跑不完 200 条食物。
CSV 是同一份官方数据，无限制、可复现、能核对条目原文。

## 三层抗震结构

| 层 | 目录 | 铁律 |
|---|---|---|
| 契约 | `src/domain/` | 纯类型 + 枚举 + selector，**禁止 import React** |
| 数据 | `src/data/` | 页面**只准**经 `repositories` 取数，禁直接 import mock |
| 视图 | `src/features/` | 各自 components/hooks，`index.ts` 唯一出口；`src/app/` 只做路由壳 |

改视觉 → 只改 `src/app/globals.css` 的 token；改数据源 → 只改 repositories；
改信息架构 → 只改 `domain/`；加模块 → 新建一个 `features/` 目录。

### 开发守则（踩过坑才写下来的）

1. **改含中文的 `.ts` / `.tsx` / `.md` 只用 write / edit 工具，不用 pwsh 写文件。**
   PowerShell 的 `Set-Content -Encoding utf8` 会把中文按 GBK 读进来再写出去，整篇变 `杩?…`；
   更糟的是 catch 不到（文件照样"写成功"），只有跑 `tsc` / `vitest` 才炸。
   pwsh 只用来跑命令、查状态。
2. **红验证（故意搞坏）的破坏代码也必须能编译。** 用 `if (false && …)` 或留 unused 变量，
   `next build` 会先挂，Playwright 的 webServer 起不来——那验的是编译器，不是行为。
3. **跑红验证前先杀掉 3100 上的旧服务。** Playwright 配了 `reuseExistingServer`，不清就会复用旧构建，
   得到"破坏后依然全绿"的假象。
4. **测试钩子只准用 `data-*`，不许为了测试加 `id`。** 详见 `docs/12-visual-assets.md` §7。
5. **Playwright 里「页面刚打开就点/塞文件」要等 hydration。** SSR 出来的 DOM 在 React 接管前
   没有事件处理，`click()` / `setInputFiles()` 会被静默丢弃——单人跑常过、整轮跑偶发红。
   做法是让组件挂一个 `data-hydrated` 标记，测试先等它，别用 `waitForTimeout` 蒙。
6. **杀 3100 要按端口杀，不要按命令行匹配。** Playwright 起的服务是 `next start` + `PORT=3100` 环境变量，
   命令行里没有 `-p 3100`：`Get-NetTCPConnection -LocalPort 3100 -State Listen` 才靠得住。
7. **红验证脚本里的「破坏片段」不能是空串。** 还原时 `source.replace("", intact)` 会把内容插到文件最开头，
   直接把文件顶成语法错（M4-1 就是这么把 `manifest.ts` 弄坏的）。用唯一占位标记，例如 `-- red-check: …`。

**这三条边界现在由 `eslint.config.mjs` 强制**（`no-restricted-imports`），不是靠自觉：

| 规则 | 违反后的样子 |
|---|---|
| `src/domain/**` 禁 React / Next / 上层 / 数据层 | `error  'react' import is restricted … domain 层不得依赖 React` |
| `src/app`、`src/features`、`src/components` 禁直接读 `@/data/mock` | `error  '@/data/mock/muscles' import is restricted … 只通过 @/data/repositories 取数` |
| `src/features/**` 禁跨模块引子路径（只认对方 `index.ts`） | 同一模块内部互相引用请用相对路径 `./Xxx` |
| Next 官方插件（`eslint-config-next` 的 `next/core-web-vitals`） | `error  Using \`<img>\` could result in slower LCP …` / `react/no-unescaped-entities` |
| `@next/next/no-img-element` 被升成 **error**（官方默认只是 warning） | 见上行；本阶段视觉一律自绘 SVG + `next/image` 的远程图配置不引入 |

> Next 15 的 `eslint-config-next` 还是 eslintrc 格式，用 `@eslint/eslintrc` 的 `FlatCompat` 桥接；
> 不叠 `next/typescript`（会再注册一份 `@typescript-eslint`，ESLint 9 报 "Cannot redefine plugin"）。

想确认规则真的还活着：临时在 `src/app/` 里加一行 `import { MUSCLES } from "@/data/mock/muscles"`，
`npm run lint` 必须报红；验证完删掉。


## 进度

| 步 | 内容 | 状态 |
|---|---|---|
| 0 | 需求澄清与方案确认 → [docs/00-plan.md](docs/00-plan.md) | ✅ |
| 1 | 脚手架 + 全局布局 + 四入口空壳 | ✅ |
| 2 | 领域模型 + mock 数据 + 仓储层 → [docs/02-data-model.md](docs/02-data-model.md) | ✅ |
| 3 | 人体肌肉（筛选 + 卡片 + 详情）→ [docs/03-muscles.md](docs/03-muscles.md) | ✅ |
| 4 | 健身器械（三轴筛选 + 卡片 + 详情）→ [docs/04-equipment.md](docs/04-equipment.md) | ✅ |
| 4.5 | 动作库独立页 + 食物增/减脂适用性 → [docs/05-exercises.md](docs/05-exercises.md) | ✅ |
| 5 | 健身用餐（USDA 溯源食物库 + 餐食组合 + 详情）→ [docs/06-nutrition.md](docs/06-nutrition.md) | ✅ |
| 5.5 | 肌肉扩容到 25 块并逐条给出处（StatPearls）→ [docs/03-muscles.md](docs/03-muscles.md) | ✅ |
| 6 | 健身日志（训练可增删改 + 体重可增删改与趋势图 + 饮食可逐条记与删，删除均可撤销 + 计划模板与开练 + 导出/导入 + 首页今日状态与 `.ics`）→ [docs/07-journal.md](docs/07-journal.md) | ✅ |
| 7 | 联调验收 + 扩展指引 → [docs/08-acceptance.md](docs/08-acceptance.md) | ✅ |
| — | **阶段一小结**（决策账本 / 踩坑 / 欠账）→ [docs/09-phase1-retro.md](docs/09-phase1-retro.md) | ✅ |
| — | **阶段二方向**（12 项软件必要条件 / 难题 / 盲点）→ [docs/10-phase2-plan.md](docs/10-phase2-plan.md) | ✅ |
| — | **阶段二施工图**（M0–M4 共 24 步，带进度勾选）→ [docs/11-phase2-steps.md](docs/11-phase2-steps.md) | 📋 |
| — | **视觉资产**（为什么全站没有图片文件却有图标：三个自绘 SVG 组件）→ [docs/12-visual-assets.md](docs/12-visual-assets.md) | ✅ |
| — | **日志适配器层**（为什么日志仓储外面有一层壳、接 Supabase 时怎么换）→ [docs/13-journal-adapter.md](docs/13-journal-adapter.md) | ✅ |
| — | **后端表结构与 RLS**（7 张表怎么建、双账号怎么验、密钥怎么放）→ [docs/14-backend.md](docs/14-backend.md) | ✅ |
| — | **需要人来做的事 + 协作约定**（只有账号持有者能点的操作、怎么回报结果、密钥纪律）→ [docs/15-collaboration.md](docs/15-collaboration.md) | ✅ |
| — | **PWA 与离线壳**（三条缓存策略、为什么生产才注册 SW、图标怎么来）→ [docs/16-pwa.md](docs/16-pwa.md) | ✅ |
| — | **待商量清单**（想做但被前置条件卡住的功能：缺什么、到齐后怎么补）→ [docs/17-backlog.md](docs/17-backlog.md) | 📋 |
| — | **无障碍与性能**（axe 守门、半透明文字为什么不合格、44px 触控策略）→ [docs/18-a11y.md](docs/18-a11y.md) | ✅ |
| — | **部署**（Vercel / 自托管、env 清单、Supabase 回调换域名、部署后 7 条验收）→ [docs/19-deploy.md](docs/19-deploy.md) | ✅ 文档完成，等真机部署 |
| — | **运维手册**（RLS 串号、配额满、迁移失败、队列卡住、缓存旧版本怎么处置）→ [docs/20-runbook.md](docs/20-runbook.md) | ✅ |
| — | **阶段二总结**（做到哪、验到什么程度、九个坑、下一步最值的六件事）→ [docs/21-phase2-summary.md](docs/21-phase2-summary.md) | ✅ |
| — | **训练进度**（容量与 1RM 的口径、并列纪录怎么算、为什么示例数据不算、踩过的四个坑）→ [docs/22-progress.md](docs/22-progress.md) | ✅ |
| — | **失败箱**（为什么要把「等会儿会好」和「再试也没用」分开、判据表、老数据兼容、踩过的四个坑）→ [docs/23-failure-box.md](docs/23-failure-box.md) | ✅ |
| — | **性能守门**（为什么不用 Lighthouse 当门槛、体积预算怎么读、运行时三项怎么量、三个坑）→ [docs/24-performance.md](docs/24-performance.md) | ✅ |
| — | **一批待商量增量**（PWA 补件 / 体脂走势 / 破纪录标记 / 未来日期口径 / 导入合并 / axe 收紧，[docs/25](docs/25-increments.md)） | ✅ |
| M0-1 | git 基线 + ESLint 分层护栏（domain 禁框架 / 视图禁 mock / feature 禁子路径） | ✅ |
| M0-2 | vitest 单测 + Playwright 三条冒烟 e2e | ✅ |
| M0-3 | error / global-error / loading 三件套 + 存储失败提示 | ✅ |
| M0-4 | 数据契约自动化（解剖出处、动作要点 ≥3）+ ERROR/WARN 分级 + `verify` | ✅ |
| M1-1 | 肌肉 25 → 60，35 条新肌肉逐条可回查出处 | ✅ |
| M1-2 | 动作 32 → 120（六模式各 ≥15），全部标「编辑内容」 | ✅ |
| M1-3 | 器械 14 → 40，动作侧器械挂载校准，用法统一标「编辑内容」 | ✅ |
| M1-4 | 食物 14 → 200（USDA SR Legacy 离线抽取），餐食 4 → 20（四档目标 × 五餐位） | ✅ |
| M1-5 | 视觉资产全部自绘内联 SVG（肌群图 / 器械图标 / 食物图标），零图片请求、首屏 JS 零增幅 | ✅ |
| M2-1 | 训练记录可编辑（新建/编辑共用一张表单）+ 删除后 10 秒撤销 | ✅ |
| M2-1b | 版本历史地基：`revision` 只存不用（每次保存 +1、撤销保持原号），老数据惰性补 1 | ✅ |
| M2-2 | 饮食日志可写：`FoodPicker`（搜索 + 最近 6 种 + 份量预设）+ 逐条删除与 10 秒撤销 | ✅ |
| M2-3 | 身体指标可编辑 + 体重趋势图（手写 SVG，7/30/90 天）+ 删除撤销，`revision` 一并补齐 | ✅ |
| M2-3b | 收尾 5 条：两点连线提示 / 饮食日期加锁 / 首尾差断言 / 时区口径 / 开发守则 | ✅ |
| M2-4 | 训练计划：写模板 → 「从这份开始练」摊成一行一组（重量当场填），计划删除也给 10 秒撤销 | ✅ |
| M2-5 | 数据逃生通道：`journal.json`（含版本号，能导回来）+ 三个 CSV；存储 key v1 → v2 真迁移并留 7 天备份 | ✅ |
| M2-6 | 今日状态（首页日志卡「上次训练在几天前 · 本周 N 次」）+ 训练详情「加入日历」导 `.ics` | ✅ |
| M3-1 | 日志仓储适配器化：出口薄壳 + `JournalAdapter` 契约（29 方法）+ 工厂唯一决定实现，页面零改动 | ✅ |
| M3-2 | 云端表结构：`supabase/migrations/0001_init.sql`（7 表 + 28 条 RLS 策略 + grant + 触发器）；远程适配器只到骨架 | ✅ |
| M3-3 | 邮箱魔法链接登录骨架（`/login` + `/auth/callback`）+ `remoteJournalAdapter` 29 方法全部接线（假 client 单测 10 条）；登录开关尚未挂界面 | ✅ |
| M3-4a | 离线写队列内核：`outbox.ts`（15 种操作、create+update 合并、指数退避、LWW 判冲突）+ `outbox-runner.ts` | ✅ |
| M3-4b | 离线接线：`withOfflineQueue`（断网 create/delete/restore 排队 + 乐观对象；**离线不修改**）+ `sync-engine`（启动/上线/30 秒兜底）+ 未同步角标与重试面板 | ✅ |
| M3-4 | 断网真机演练：登录 → DevTools 离线 → 记一笔（「待同步 1 条」出现）→ 重试后清零、记录进云端。演练还抓出「时长 0 触发云端约束、队列永久卡死」的真 bug（已修） | ✅ |
| M3-5 | 本地→云端迁移：卡片 + 不搬示例数据 + 保 id（先清后写，再搬不翻倍）；**迁移前自动下载备份**；**云端非空必须二次确认、读不到云端就不搬**（搬家是替换不是追加）；**逐条对 id** 说清「覆盖几条 / 新增几条 / 会没掉几条」（导入与迁移共用同一句）。顺带修掉「没填时长」的训练在导出/迁移时被静默丢掉的真 bug | ✅ 备份、闸、条目级对比、真会话 e2e、**真迁移手动验收**（8 条 → 3 条、id 保持、再搬不翻倍） |
| M4-1 | PWA：`manifest.ts`（standalone + 三图标）+ 手写 `public/sw.js`（导航网络优先 / 静态缓存优先 / 不碰写与跨域）+ `/offline` 兜底页；e2e 含真断网 `reload()` | ✅ |
| M4-2 | 隐私与条款：`/privacy`（存哪 / 谁能看 / 怎么删，逐条对应实现）+ `/terms`；「删除我的全部记录」在云端模式下真删云端行再清本机 | ✅ |
| M4-3 | 无障碍：跳过导航 + 44px 触控目标（仅粗指针）+ axe 扫 7 页；对比度把 204 处半透明文字改实色（原本 7 页全红） | ✅ |
| M4-4 | 部署与运维：Vercel 上线（`https://exercise-journal.vercel.app`）+ env 清单 + 部署后 7 条验收 + 9 类故障的运维手册；线上登录可用、PWA 与兜底页在正式域名验过 | ✅ |
| M4-4b | 断网错误形状修复：`describeError` + `isTransportFailure`（`[object Object]` 与「认不出网络错误」两个真 bug） | ✅ |
| M4-4c | 构建号（页脚 `v0.1 · <hash>`）+ SW v4 接管自动刷新（解决「线上修好了、浏览器还跑旧 JS」） | ✅ |
| M4-5 | CI（`.github/workflows/ci.yml`：verify + build + e2e）+ 阶段二总结（[docs/21](docs/21-phase2-summary.md)） | ✅ |
| M4-12 | 性能守门（`npm run check:budget` 首屏 JS 体积预算进 CI + `tests/e2e/perf.spec.ts` 量 LCP/CLS/TBT，[docs/24](docs/24-performance.md)） | ✅ |
| M4-13 | 一批待商量增量：PWA 补件、体脂走势、破纪录标记、未来日期口径、导入「合并」模式、axe 拦 moderate（[docs/25](docs/25-increments.md)） | ✅ |
| M4-14 | 会话与兜底页收尾：兜底页资源清单改构建期生成、修掉「自检把登录态用废」、断网链路用例（[docs/16](docs/16-pwa.md) §6.6 / [docs/14](docs/14-backend.md) §10.1） | ✅ |
| M4-15 | 相对力量（#32）：进度页按「单组最大 ÷ 体重」横向比较，体重取训练当天或之前最近一条、超 30 天判过期不算倍数，算不出的行保留并写明原因（[docs/22](docs/22-progress.md) §8） | ✅ |
| M4-16 | 云端探测改轻量清单（#35）：适配器加 `listJournalLabels()`，迁移/导入只说清「哪几条」而不再拉四张全量表（[docs/14](docs/14-backend.md) §10.2） | ✅ |
| M4-17 | 浅色主题（#20）：只覆盖 10 个颜色 token（橙压暗到 5.7:1）+ `<head>` 内联脚本防首帧闪 + 右上角两态开关，浅色下三页 axe 无阻断（[docs/26](docs/26-theme.md)） | ✅ |
| — | 食物按营养素反查（`/nutrition` 的 `minProtein` / `maxKcal`，每 100g 口径，条件在 URL 上） | ✅ |
| M5 | 观测地基：内存遥测（6 档阈值、环缓冲）+ 适配器代理 + `JournalDataError` + `/diagnostics` 导出 + 慢提示 + Sentry Loader 懒加载（[docs/29](docs/29-observability.md)） | ✅ |
| M6 | 数据层：分页 50、15 秒查询缓存（单飞+写后失效）、写路径 RPC（create 3→1、update 4→2、clear 4→1，缺函数自动回退）、导入分批 100（1000 条 ≤14 次）、聚合 RPC（动作历史/进度汇总）、`workout_sets(owner_id, exercise_id)` 索引 | ✅ |
| M7 | 登录与会话：邮件验证码 6–10 位 + 可选密码、刷新单飞、过期不静默切本机、导航期 0 次鉴权请求守门 | ✅ |
| M8 | 压测：`bench:seed/load/clean` + S1–S8 + 1000 条长列表用例 + 容量与降级（[docs/30](docs/30-bench.md)） | ✅ |
| M9-7～M9-11 | 肌肉图谱：搜索/部位整组高亮 + 真 3D 人体（GLB 1.53 MB、60 块、单块/整组高亮、无 WebGL 回退，CC BY-SA 4.0） | ✅ |
| M9 P0-1～P0-6 | 组间计时器（✅ 12-07）/ 复制上次训练（✅ 12-08）/ 重复昨天饮食（✅ 12-08）/ 周报 + 纪录墙（✅ 12-08）/ 空状态引导（✅ 12-08） | ✅ |
| M10 | 阶段三总结与交接（[docs/31](docs/31-phase3-summary.md)） | ✅ |
| M4-8 | 失败箱打磨：人话原因（权限给「去登录」）+ 云端原文收进展开项、断网不计重试次数、丢弃两击确认、页头拆成「待同步 N / 失败 M」；离线写入后详情页与列表逐条说明「存在本机、联网自动补」（#30）；训练列表改真 `<table>` + `th scope`（#25），[docs/07](docs/07-journal.md) §8.9 | ✅ |
| M4-9 | 体重历史与饮食列表也换成真表格（`data-metric-table` / `data-diet-table`，`caption` + `th scope` + 可聚焦滚动容器 + 列数提示），离线角标铺到这三张表（#25/#30 收口），[docs/07](docs/07-journal.md) §8.10 | ✅ |
| M4-10 | 开练页就地改目标组次（#22）：计划 banner 下多一块「计划目标」，`−`/`+` 改组数、改每组次数，组次行同步增减；改的只是这一次，要写回计划得按「把改动存回计划」，[docs/07](docs/07-journal.md) §8.11 | ✅ |
| M4-7 | 失败箱：`/journal/data` 里「同步不了的 n 条」逐条列出（动作名 + 目标 + 试了几次 + 云端原话 + 重试/丢弃），页头角标在待同步归零时改显示「同步失败 n」，[docs/23](docs/23-failure-box.md) | ✅ |
| M4-6 | 训练进度：动作详情页「你的记录」（最大重量 / 最佳单组容量 / 1RM 估算 / 走势）+ `/journal/progress`（按动作汇总表 + 12 周频率柱图，[docs/22](docs/22-progress.md)） | ✅ |

## 日志数据存在哪

`localStorage`，key `exercise.journal.v2`（+ 种子标记 `exercise.journal.seeded`）。
从 v1 升上来时会在**第一次读取**做一次迁移：先备份原文到 `exercise.journal.v1.backup`（保留 7 天），
再搬进 v2 并删掉旧 key；解析不了就只留备份、不搬（`/journal/data` 会提示还剩几天）。
首次访问会播 **9 条**示例记录（3 条训练 + 3 条身体指标 + 3 条饮食，id 都以 `demo-` 开头，页面顶部有提示条和一键清空）。
**换浏览器或清缓存即丢**——所以 `/journal/data` 提供了导出：`journal.json` 可以再导回来，三个 CSV 是给人看的。
读写实现集中在 `src/data/repositories/journal.local.ts`（经 `src/data/adapters/` 的工厂切换），
页面只认 `@/data/repositories` 这一层出口——换存储不动界面。

云端表结构见 `supabase/migrations/0001_init.sql`，阶段三的四个函数/索引在 `0002`–`0004`（一次性执行用根目录 `supabase/apply-phase3.sql`，自检用 `supabase/verify-phase3.sql`）。
远程适配器现在 **36 个方法**，登录已经挂到界面上：`/login` 支持**6–10 位邮件验证码**（也可点链接），
登录后账号菜单里能设密码、以后用密码直接进；有会话时导航期**不发额外鉴权请求**。

## 解剖数据从哪来

60 块肌肉的起止点与神经支配，**没有一条凭记忆写**。出处分三套：

- **StatPearls**（NCBI Bookshelf 托管，CC BY-NC-ND 4.0）——阶段一新增的 20 块，
  每条 `anatomy.sourceRef` 带 `NBKxxxxxx`、PMID 与可读版链接；
- **《Gray's Anatomy》第 42 版**——最早录入的 5 块（胸大肌/背阔肌/股四头肌/臀大肌/腹直肌）；
- **M1-1 新增的 35 块**——NCBI 与 statpearls.com 这一轮整批反爬（reCAPTCHA / Cloudflare 403），
  改抓「能打开、正文能搜到原句」的来源：Wikipedia 22 / TeachMeAnatomy 8 / Loyola 2 / Wheeless 1 / OpenStax 1，
  许可写在 label 里；35/35 都做过「HTTP 200 + 正文原句比对」的可回查验证，方法见 [docs/03-muscles.md](docs/03-muscles.md) §9。

两个实操坑：NCBI 直链会撞反爬，要读
`https://www.ncbi.nlm.nih.gov/sites/books/NBKxxxxxx/?report=printable`；
找 NBK 号用 E-utilities（`esearch` + `esummary` 取 `chapteraccessionid`），别用整标题搜。

将来新增肌肉，**先落 `null` + `anatomy.verified=false` 显示「待校对」，补到出处再改 `true`**——
不许为了页面好看先填一个"大概对"的值。

## 动作要领从哪来

120 个动作的 `instructions` / `safetyNotes` 是**编辑整理的通用做法**，不是某本教材的原文，
所以 120 条全部 `data.verified=false` + note「编辑内容，非权威来源」，卡片与详情页亮「编辑内容」角标。
等以后某批动作真有可引原文，再单独改成 `verified:true` —— 类型（`Provenance`）和界面都已备好。

## 三维模型怎么再生成

`public/models/muscles.glb`（Draco 压缩后 1.20 MB，60 个单块肌肉节点 + 22 根骨骼，**不含人体外壳**）由
[Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) 导出，原模型 **CC BY-SA 4.0**；
我们做了合并、减面、按 slug 重命名，导出物同样按 CC BY-SA 4.0 提供（`/terms` 有署名）。
模型是静态资产，不进 JS bundle；`check:budget` 守 4 MB 上限，滚到解剖台、进入视口才下载。

只保留肌肉层：`--no-body` 不会导出 `BodySurface` / `BodyBriefs` / `BodyNails` / `BodyHair` / `EyeSclera` / `EyeIris`；肌肉节点名就是 slug。
骨骼 22 根（pelvis / spine_01–03 / neck / head / clavicle·upperarm·forearm·hand·thigh·shin·foot·toe 各左右），
引擎暴露 `listBones()` / `setPose()` / `clearPose()`；**权重仍是实验级**（这套 242 块拼壳上自动权重会撕裂），
所以界面暂不放「动作」按钮，等换单壳网格或专业 rig 再接逐帧动画。
Draco 解码器在 `public/models/draco/`（从 `node_modules/three/examples/jsm/libs/draco/gltf/` 拷来，别手改）。

重新生成（一次性，约 6 分钟）：

```bash
# 1) 素材放到 .cache/（已 gitignore）：Z-Anatomy.zip 解压出 Z-Anatomy/Startup.blend
#    Blender 用便携版解压到 .cache/blender/bin，不装系统
# 2) 列对象清单（UTF-8，脚本自己写文件，别用 > 重定向）
blender.exe -b .cache/blender/z-anatomy/Z-Anatomy/Startup.blend \
  --python scripts/atlas-export.py -- --inspect --list .cache/blender/inspect.txt
# 3) 生成 slug → 对象名映射（60 块；改话术/补别名都改这个脚本）
node .cache/blender/build-map.mjs        # → scripts/atlas-map.json
# 4) 导出 GLB（只要 60 块肌肉 + 骨骼，Draco）+ 节点清单
blender.exe -b .cache/blender/z-anatomy/Z-Anatomy/Startup.blend \
  --python scripts/atlas-export-v3.py -- --mapping scripts/atlas-map.json \
  --out public/models/muscles.glb --max-tris 4000 --no-body --rig
#    没有 --rig 时 sidecar 仍是 v2（纯静态模型）；带 --rig 才是 v3（22 根骨骼）
#    去掉 --no-body 会连人体外壳一起导出（M9-14 起页面不用了，别加回去）
# 5) 用浏览器验收（体积预算会连 GLB 一起查）
npm run check:budget
```

两个踩过的坑写进 docs/28 M9-8：`join()` 不能拿 0 面对象当 active（否则整块变空壳）；
join 后要把残留原对象删掉，否则 GLB 会多出上百个节点、体积翻十倍。

## 免责

全站内容仅供健身知识学习与训练参考，**非医疗建议**。详见 `/disclaimer`。
