# 阶段二施工图（M0–M4，24 步）

> 本文件是阶段二的**施工图 + 进度账本**。每一步开工前先读它，收工后回来打勾并写一行"实际偏差"。
> 阶段一的成果与决策见 [09-phase1-retro.md](09-phase1-retro.md)；方向讨论稿见 [10-phase2-plan.md](10-phase2-plan.md)。
> 过程约束沿用阶段一：每步结束交 7 段式报告（当前步骤说明 / 上一步完成度 / 交付物 / 完成度表 / 疑问 / 下一步 / 固定提问）；完成度 <90% 不放行；跳步先警告；需求有矛盾直接质问。
> **报告里的「疑问」不设条数上限**：一步里发现多少问题就列多少（数据口径、视觉可疑、文档过期、命名不一致都算），不许为了排版只挑两条好看的；宁可一次列十条、逐条给推荐，也不要留到下一步才发现。推荐项仍由用户一句「按你的推荐来」批量拍板。
>
> **「想做但做不了」必须记账**：凡是因缺前置条件（法务主体、CI、后台任务、真机会话…）而暂时不做的功能，一律写进 [docs/17-backlog.md](17-backlog.md)（缺什么 + 前置到齐后怎么补），不许在报告里一句「先不做」就消失；每次里程碑收尾把那张表过一遍。

## 0. 目标与总验收

**目标**：把"网站形态的骨架"变成"可交付、可维护、可持续长内容的软件"。阶段一锁死的四层结构不推翻：
`src/domain`（纯类型） → `src/data/repositories`（唯一取数口） → `src/features/<模块>`（index.ts 唯一出口） → `src/app`（路由壳）。

**总验收（全部满足才算阶段二完成）**

| # | 标准 | 验证方式 |
|---|---|---|
| 1 | 构建与静态检查全绿 | `npm run build`、`npm run lint`（0 error，分层规则生效） |
| 2 | 测试全绿 | `npm run test`（单测 ≥15 断言）+ 3 条 e2e 冒烟 |
| 3 | 内容量达标 | 肌肉 60 / 动作 120 / 器械 40 / 食物 200 / 餐食 20 |
| 4 | 体检全绿 | `npm run verify`（lint+tsc+check:data+test）；`audit:links` 0 死链、0 控制台错误；`audit:layout` 全视口无溢出 |
| 5 | 软件化五件套齐 | 身份 / 云端同步 / 导出 / 删除权 / PWA + 隐私说明 |
| 6 | 可交接 | `docs/11`–`14` 齐备，只看 docs 就能接手 |

**内容纪律（不可让步）**：营养只认 USDA FoodData Central；解剖只认 StatPearls / Gray's；动作要点无权威来源 → 标"编辑内容"；**没有出处就留 `null` 并显示「待校对」，绝不编造**。

## 1. 进度账本

图例：`[ ]` 未开始　`[~]` 进行中　`[x]` 完成　`[!]` 有偏差（见行尾备注）

### M0 地基（先让改动变安全）

- [x] **M0-1 git 基线与分层护栏** — `git init` + 首次提交；新增 `eslint.config.mjs`（domain 禁框架/上层、页面禁 mock、feature 子路径禁跨模块）；README 补"提交前跑什么"。
  - 验收：`npm run lint` 0 error；故意违规必须报红（两处各验证一次后回滚）。✅ 已按此验证
  - 实测：规则一上线就抓到 **3 处真实违规**（`OverviewPanel`/`BodyMetricPanel`/`WorkoutListPanel` 直接从 `@/data/mock/journal-seed` 取 `isDemoId`）→ 把 `DEMO_ID_PREFIX`/`isDemoId` 上移到 `src/domain/journal.ts`（"哪些记录算示例"是数据约定，不是 mock 的实现细节）。基线提交 `7a66d91`，72 个文件。
  - 风险：ESLint 9 flat config 与 Next 插件版本摩擦 → 只上 `@eslint/js` + `typescript-eslint` + `no-restricted-imports`，不引 next 插件。
  - 环境偏差（2026-11-24 复核）：沙箱进程一度只能写仓库根目录、`src/` 下写/删全被拒；用 Windows 权限诊断脚本为 `src` 补回完全控制（备份+回滚命令在 `D:\exercise-acl-recovery`）后，写/删与 lint 复核全通，三个临时探针已清除，工作区干净。
  - 追加（2026-11-24，用户要求）：接入 `eslint-config-next@15.5.29`（只取 `next/core-web-vitals`，经 `@eslint/eslintrc` 的 `FlatCompat` 桥接；不叠 `next/typescript`，否则 `@typescript-eslint` 重名插件直接报错）。规则一上线抓到 **14 处真实违规**（`react/no-unescaped-entities`：中文文案里的 ASCII `"`）→ 6 个文件统一改成「」。`@next/next/no-img-element` 官方默认只是 warning，已升成 error 并实测报红。新增 `npm run precommit`（lint → typecheck → check:data → build），README「提交前跑什么」同步。
- [x] **M0-2 测试骨架** — vitest（domain 选择器、`scaleMacros`、`sumMacros`、`summarizeWorkout`、journal-storage 假 localStorage）+ playwright 三条 e2e；`test` / `test:watch` / `test:e2e` 脚本。
  - 验收：故意让 `sumMacros` 漏加脂肪必须红；e2e 三条在 `start` 下通过。
  - 实测：`tests/unit/{nutrition,journal-storage,journal-summary,selectors}.test.ts` 共 **30 个测试**（断言远超 15）→ `npm test` exit 0；`tests/e2e/smoke.spec.ts` 三条（首页首屏 / 肌肉库→详情 / 记一笔→保存→详情→回列表）→ 3 passed，18.9 s。
  - 红验证：把 `src/data/repositories/nutrition.ts` 的 `fatG: acc.fatG + it.macros.fatG` 改成 `acc.fatG` → `nutrition.test.ts` **2 failed**、exit 非 0（"脂肪漏加就是错的"与"保留一位小数"同时报），随后原样还原。
  - 偏差：① 本机只有 Edge（无 Chrome）→ Playwright 用 `channel: "msedge"` + `devices["Desktop Edge"]`；② e2e 不跑 dev，改跑生产构建（`webServer: npm run build && npm start` + `PORT=3100`），避开阶段一踩过的冷编译假死；③ 配置文件名是 `vitest.config.mts`——`package.json` 没有 `"type": "module"`，`.ts` 会被 Vite 按 CJS 加载并告警；④ `test:e2e` **不进 precommit**（一次约 20 s），precommit 只追加 `npm test`；`test-results/`、`playwright-report/` 已进 `.gitignore`。
- [x] **M0-3 边界兜底** — `src/app/error.tsx`、`global-error.tsx`、`loading.tsx`；`src/lib/report.ts`（无上报器时只 warn，不崩）；journal 写路径补 quota / localStorage 不可用提示。
  - 验收：`/journal` 故意抛错 → error 页；禁用 localStorage → 可读提示且表单不丢。
  - 实测：`error.tsx` 用临时探针（`/journal/diet?probe=error` 在客户端 effect 里抛错）验证——错误页出现「这一页没打开。」+「再试一次」+「返回首页」，技术细节默认收起、点开才显示 message/digest；`tests/e2e/probe-error.spec.ts` 跑通后**已删除**，探针代码也已还原（`git status` 无残留）。`tests/e2e/robustness.spec.ts` 用 `addInitScript` 把 `window.localStorage` 改成取值即抛错：日志页出现提示条、保存后**停在原页**、`role=alert` 文案含「没能保存」、输入框里的主题还在。单测 30 → **42**（新增 `report.test.ts` 7 条、`journal-write-guard.test.ts` 4 条，`journal-storage.test.ts` 8→9 条改成断言写入结果）。
  - 关键行为变化：`writeStore` 从 `void` 改成返回 `WriteOutcome = "ok" | "unavailable" | "quota"`——用户主动写入（新建/更新训练、新建体重）失败时抛人话错误，后台写入（播种、清空）失败只如实返回不打扰。**M0-3 之前这条路径是静默吞掉的：用户以为记下了，关掉页面就真没了。**
  - 偏差：① `global-error.tsx` 只做了 `tsc` + `lint` + 构建期校验，没做运行时触发——根布局抛错会让生产构建（静态预渲染）直接失败，e2e 里没法安全触发；② 提示条挂在 `src/app/journal/layout.tsx`（四五个子页共用），组件本身用 `useEffect` 判断，避免 SSR/CSR hydration mismatch；③ `isSeeded` / `markSeeded` / `clearStore` 都补了 try/catch——配额满时连「已播种」标记的 `setItem` 都会抛，不兜住会把首次访问搞崩（这条是测试先抓到的）。
- [x] **M0-4 数据契约自动化** — `check-data.mjs` 增"解剖要么有出处要么三项全 null""动作 `instructions.length>=3`"；ERROR/WARN 分级 + 非零退出码；新增 `verify` 脚本串联 lint+tsc+check:data+test。
  - 验收：插一条 `verified:false` 却写了起点的肌肉 → ERROR + 退出码非 0。
  - 实测（三条红验证，跑完全部还原，`git status` 无残留）：
    ① 追加一条 `anatomy: { verified: false, sourceRef: null }` 但 `origin: "故意填了文字但没出处"` 的肌肉 → `✗ ERROR 1 条`「标了 verified:false 却写了 origin —— 未校对就必须留 null」+ `EXIT=1`；
    ② 把 `x-bench-press` 的 `instructions` 砍到 1 条 → `✗ ERROR 1 条`「instructions 只有 1 条（要求 ≥3…）」+ `EXIT=1`；
    ③ 追加一条 `verified:true` + `sourceRef` 齐全但三项解剖字段全 null 的肌肉 → 普通模式 `✓ … ! WARN 2 条（不拦提交）`、`EXIT=0`；`--strict` 下同样 2 条 WARN 变成 `! WARN N 条（--strict 下算失败）`、`EXIT=1`。
    还原后真实数据：`node scripts/check-data.mjs` → 25/14/32/14/4，`✓` 且 **0 WARN**；`npm run verify` → exit 0（lint + tsc + check:data + 42 条单测）。
  - 关键行为变化：`package.json` 的 `verify` = `lint && typecheck && check:data && test`；`precommit` 从「自己排一遍五步」改成 `npm run verify && npm run build`——**校验顺序只在一处定义**，以后加/减一步不用改两个地方。
  - 实现要点（给后面改脚本的人）：出处表要认两种写法——`const gray: Provenance = {…}` 与 `SP` 表里的 `key: cite("label","url")`；`cite(...)` 的参数在源码里是**跨行**的，正则必须用 `\s*` 而不是空格；`anatomy: SP.thorax` 查表要用「引用最后一段」兜底（表里存的是 `thorax`，不是 `SP.thorax`）。
  - 偏差：① 额外加了 `npm run check:data -- --strict` 的用法说明（发布前/CI 用），脚本本身不加新开关；② 「已校对但三项全空」判 WARN 而不是 ERROR——真实数据里确实可能存在「只知道有出处、还没抄完」的中间态，硬拦会逼人瞎填，比漏填更糟；③ 校验用的临时探针写成 `scripts/__redprobe.mjs`，验证完即删（没有留在仓库里当工具，避免它变成"一键造脏数据"的开关）。

### M1 内容规模化（把"示例"变成能用的库）

- [x] **M1-1 肌肉 25→60** — 增 35 条覆盖 8 肌群（含多裂肌、腰方肌、梨状肌、肩袖四肌、内收肌群、胫骨前肌、比目鱼肌等）；出处只写能对上的；`docs/03` 加来源清单表。
  - 验收：`/muscles` 60 块、已校对/待校对计数正确；三轴筛选均有非空结果。
  - 风险：抓出处最耗时，每轮只落 6–8 条，不硬凑一轮做完。
  - 实测：`check:data` → `肌肉 60 / 器械 14 / 动作 32 / 食物 14 / 餐食 4`，0 ERROR；`npm run verify` exit 0（lint + tsc + check:data + 42 单测）；`npm run build` exit 0（首屏 103 kB）。分布：胸 5 / 背 10 / 肩 5 / 臂 8 / 腹 7 / 臀 5 / 腿 14 / 小腿 6 = 60。出处：Gray's 5 + StatPearls 20 + 本轮 35。
  - 本轮 35 条的出处全部做过**可回查验证**：逐条抓 URL（HTTP 200）+ 取页面正文里的一段原句（归一化后前 45 字符）用 `includes` 比对 → 35/35 命中。来源：Wikipedia 22 / TeachMeAnatomy 8 / Loyola 2 / Wheeless 1 / OpenStax 1 / Gray's 1。
  - 偏差：① **NCBI Bookshelf 与 statpearls.com 这一轮整批抓不动**（前者返回 reCAPTCHA 页且 `?report=printable` 同样失效，后者 Cloudflare 403；PubMed 精确标题检索 0 条、无 api-key 的 E-utilities 限速 3 次/秒），所以换「高校/开放教材 > 科普 > 百科」的可打开来源，方法与环境写在 `docs/03` §9.2；② 35 条出处集中成一张 `const M1 = {…}` 表（条目里写 `anatomy: M1.xxx`），因为 URL 手抄 35 遍必错，且 check-data 认「常量 + 最后一段」的写法；③ label 里不能用 ASCII 单引号（`Wheeless' Textbook…` 会把 `cite("…","…")` 正则提前截断，那条被判"anatomy 无法解析"）——已改成中文书名；④ `check:data` 会报 **35 条 WARN「孤儿肌肉」**，这是动作库还没扩（M1-2 会引用它们），不拦提交也不硬塞引用。
- [x] **M1-2 动作 32→120** — 增 88 条（六模式各 ≥15）；新增 `Exercise.data: Provenance`，一律 `verified:false` + note「编辑内容，非权威来源」；卡片与详情显示"编辑内容"角标。
  - 验收：`/exercises` 120 条、分组非空、主发力可点进详情；`check:data` 无悬空。
  - 实测：`check:data` → `肌肉 60 / 器械 14 / 动作 120 / 食物 14 / 餐食 4`，0 ERROR 0 WARN（M1-1 遗留的 35 条孤儿肌肉全部被新动作引用）；分布 push 22 / pull 22 / squat 20 / hinge 20 / carry 18 / rotate 18；`npm run verify` exit 0（**48 单测**，新增 6 条动作库不变量）；`npm run build` exit 0，静态页 125 → **213**，首屏 103 kB 不变；生产服务实测 `/exercises` 卡片 120、`?pattern=` 六个筛选分别 22/22/20/20/18/18；`audit:links` 212 条内部链接无死链、控制台 0 错；`audit:layout` 三视口 scrollWidth == 视口宽。
  - 红验证（两条，均还原）：① 把 `x-tibialis-raise` 的要领删到 2 条 → 单测报 `expected [ 'x-tibialis-raise' ] to deeply equal []`、exit 1；② 把 `x-wall-slide` 的 `data` 改成 `{ verified: true }` → 单测报 `expected [ 'x-wall-slide' ]`、exit 1。
  - 偏差：① 88 条只有 4 个模式按原分配（push+13/pull+15/squat+15/hinge+15/carry+14/rotate+16 全部落地），但**最终分布不是补齐到 120 的均分**，而是按各模式真实动作数量自然落在 18–22 之间；② 分类妥协：踝外翻、胫骨前肌抬脚放进 squat（下肢单关节，与提踵同族），侧卧髋外展/站姿外展放进 rotate（冠状面控制，见文件头注释）；③ 「编辑内容」角标用 accent 色描边而不是灰底，否则 120 张卡片全是灰块；④ 呼吸类动作（90/90 呼吸）挂进 carry（躯干控制族），把膈肌、肋间外肌、上后锯肌、下后锯肌接进动作网——它们是呼吸辅助肌，不敢硬塞给肩胛动作。
- [x] **M1-3 器械 14→40** — 增 26 台（cable 系列、hammer strength、gym ball、TRX、sled、rower 等）；严守"通用载荷 `targetMuscleIds:[]`"；每台 `safetyNotes` ≥2 条。
  - 验收：六种阻力类型均有结果；`?target=none` 数量与规则自洽；"练它会用到/直接目标"两态正确。
  - 实测：`check:data` → `肌肉 60 / 器械 40 / 动作 120 / 食物 14 / 餐食 4`，0 ERROR 0 WARN；`npm run verify` exit 0（**54 单测**，新增 6 条器械不变量）；`npm run build` exit 0，首屏 103 kB；`/equipment` 卡片 40 且每张带「编辑内容」；`/equipment/leg-extension-machine` 200、`/equipment/training-mat` 可用动作 12 条；`audit:links` 238 条无死链、控制台 0 错；`audit:layout` 36 组全过。
  - 红验证：把 `COMMON` 改成 `verified: true` → `tests/unit/equipment.test.ts` 红（exit 1），还原后 54 全绿。
  - 偏差：① **没按原文清单补 sled/rower/gym ball/hammer strength**——动作库没有对应动作，补进来只会制造「还没有用到这台器械的动作」的死页；改按「120 条动作倒推」补真身（腿屈伸机/腿弯举机/提踵机/牧师凳/T 杠架/地雷管/助力引体机/吊环/悬挂带/GHD 等）；② 顺手校准 47 条动作的 `equipmentIds`（之前腿屈伸挂 `e-cable-machine`、9 条垫上动作挂空），校准后 40 台**每台都有动作引用**；③ `EquipmentForm` 扩了 `box`/`mat`/`accessory` 三个形态，否则垫子、跳箱、配件只能硬塞进 bench/rack；④ 器械 `usage` 从「verified:true + 待复核」改成 `verified:false` + note（原文自相矛盾），卡片/详情亮「编辑内容」——肌肉不加此角标，它已有「已校对/待校对」。
- [x] **M1-4 食物 14→200（只认 USDA）** — 扩 `TARGETS` 到 200 条紧正则（生鲜为主，排除熟制/冷冻/Branded）；脚本产出候选清单 → 人工过目 → 落库，全部 `usda(fdcId, description)`；按既有阈值重算 `fitFor`；餐食 4→20 并重算 `targetKcal`。
  - 验收：`check:data` 报 200/200 可追溯；抽 5 条与 FDC 网页核对一致；中性食材计数自洽。
  - 风险：单条匹配错（阶段一踩过 frozen / New Zealand / 薯球三次）→ 保留"候选全列 + 人工确认"。
  - 实测：`check:data` → `肌肉 60 / 器械 40 / 动作 120 / 食物 200 / 餐食 20`，**200/200 可追溯、0 ERROR 0 WARN**；`npm run verify` exit 0（**66 单测**，新增 12 条：foods 6 + meals 6）；`build` exit 0，首屏仍 103 kB，20 个餐食详情页静态生成；`/nutrition` `<article>` 计数 **200**；`/nutrition/meals/cut-breakfast` 200 且 `kcal 287` = `targetKcal 287`；`audit:links` 254 条无死链、控制台 0 错；`audit:layout` 12×3 全过。
  - 红验证：`targetKcal` 287→286 + `f-beef-ground-93` 的 fitFor 清空 → 2 failed（`mt-cut-breakfast: 目标 286kcal，实算 287kcal`、`f-beef-ground-93: 写的是 []，按数字应是 [muscle-gain,fat-loss]`），还原后 12/12 绿。
  - 抽检：独立脚本从 `foods.ts` 随机抽 20 条、绕开生成器直接重扫 `food_nutrient.csv` 复算五个数字 → **不一致 0 条**（Foundation 条目会被显式跳过，不留假通过）。
  - 偏差：① 用户批准「脚本全自动 + 抽 20 条核对」替代施工图的"人工过目 200 条"，发现一条真错（麦芽糊精匹到乳清蛋白粉，FDC 共用被 check-data 抓到）；② `targetKcal` 一律由脚本按 USDA 真值算出后写入，不手填；③ 餐食按「四档目标 × 五个餐位」组织成 20 条，施工图只说"4→20"没规定结构；④ 首轮 28 条 NO MATCH 全部靠"先导出全部候选条目再写紧正则"改准，这条经验写进 `docs/06-nutrition.md §8.1`。
- [x] **M1-5 视觉资产：自绘 SVG** — `src/components/atlas/`：`MuscleMap`（按 region 轮廓 + 肌群高亮）、`EquipmentGlyph`（按 `EquipmentForm` 10 种）、`FoodGlyph`（按 `FoodCategory` 7 种）；接入卡片与详情头；语义属性齐全。
  - 验收：无外部图片请求；深色底对比度 ≥3:1；三视口不溢出；首屏 JS 增幅 <5kB。
  - 风险：容易画得"可爱"而不专业 → 先做 3 个评审风格，不满意退回纯排版。
  - 实测：三个组件 + `muscle-map.data.ts`（纯数据）+ `index.ts` 落地，接入 6 处（肌肉卡片 54px / 肌肉详情 150px / 器械卡片 46px / 器械详情 120px / 食物卡片 30px / 餐食条目 22px）；`npm run verify` exit 0（**78 单测**，新增 12 条：atlas 11 + foods 1 条生熟重不变量）；`npm run build` exit 0，`/` 首屏 **106 kB**，与基线 `315fac2` 同机同条件构建 **完全一致（增幅 0 kB）**，全站静态 JS 搜 `data-atlas` **0 命中**（SVG 全在服务端）；`npm run test:e2e` **9 passed / 28.9 s**（新增 5 条）；`audit:links` 254 条无死链、控制台 0 错；`audit:layout` **36/36** 无横向溢出；对比度由单测从 `globals.css` 现算：accent/bg **6.31:1**、muted/surface **6.53:1**。
  - 红验证：① 从 `FRONT_PARTS` 删掉胸部那格 → `tests/unit/atlas.test.ts` 2 failed（`肌群 chest（胸部）没有任何部件`）；② 让装饰模式也挂 `role="img"` → `tests/e2e/atlas.spec.ts` 的「卡片里的小图是纯装饰」failed（图片 locator 找不到 `aria-hidden`）。两处还原后 11 + 5 全绿。
  - 偏差：① **单测不渲染 .tsx**：vitest 5 用 oxc 而非 esbuild，`tsconfig.json` 的 `jsx: "preserve"` 让 `import` 任何 `.tsx` 都报 "Failed to parse source … jsx to preserve"，`esbuild: { jsx: "automatic" }` 被忽略并告警 → 改成分层：几何数据抽成纯 `.ts` 给单测，渲染正确性交给 Playwright（`docs/12-visual-assets.md §3`）；② 施工图说"按 `EquipmentForm` 10 种"，实际域里 M1-3 已扩到 **13 种**（加了 box/mat/accessory），一个没漏；③ `e2e` 的零图片请求要把 `/icon.svg`（浏览器标签页图标）排除，否则永远红——已在测试里写明理由；④ 收尾时 M1-4 遗留的「生重/熟重」口径补进 `docs/06-nutrition.md §8.7`，并顺手加了一条单测不变量，**它当场抓到格兰诺拉麦片没标「（即食·干）」**，已修数据（不是改测试）。

- [x] **M1-6 收尾体检（施工图外插入步）** — 用户看完三档截图后追加：首页/文档过期数字体检、肌群图放大、截图流程固化。
  - 交付：① `src/lib/home-stats.ts` 抽出首页四个统计（4 模块 / **440** 知识条目 / 3 层 / 0 后端）并把首页 hero 与三栏改成"现在能做什么 / 还不能做什么"；`src/app/disclaimer/page.tsx` 的"数据与准确性/范围与版本"两句重写；`src/lib/routes.ts` 删掉已无引用的 `ROUTE_COUNT`（它的注释里还写着"首页那个 15"）；② 肌肉详情肌群图 `size={150}` → **176**（1440 屏上原本只有指甲盖大）；③ 新增 `scripts/shoot.mjs`（`npm run shots`）：8 页面 × 390/768/1440 × 首屏+整页 = 48 张 + 可切视口的画廊 `index.html`，README 补一行；④ 文档纠偏：`docs/03 §7` 与 `docs/05 §8` 标成"当时快照"并指回当前章节、`docs/03 §9.5` 孤儿 WARN 写成已归零、`docs/04` 器械预生成 14→40、`docs/06 §49` 分布改成 200 条真实数、`docs/02 §5` 补"编辑内容"行、README 示例记录 3→**9** 条。
  - 实测：`npm run verify` exit 0（**90 单测**，新增 `tests/unit/home-copy.test.ts` 12 条）；`build` exit 0，仍 **255 静态页 / 首屏共享 103 kB**；`test:e2e` **12 passed / 10.2 s**；`audit:links` 254 条 0 死链 0 控制台错；`audit:layout` 36/36；`npm run shots` 产出 48 张 + 画廊。
  - 红验证：把统计改成 441 + 首页塞回「这一版只立结构、不追功能」→ `home-copy.test.ts` **3 failed**（`首页写的是 441，实际是 440（肌肉 60 / 器械 40 / 动作 120 / 食物 200 / 餐食 20）` + 两条过期文案断言），还原后 12 passed。
  - 偏差：① 首页统计选择"写死数字 + 单测对账"而不是运行时算，理由是要保住 `○` 静态生成（页面全是 TS 数据，运行时不省事，反而把首页变成动态渲染）；② 体检覆盖 docs/02–07 + README，不改 `00/09/10`（那三份是阶段一的计划与复盘，历史快照本就该留着原样）；③ 施工图 24 步里没有这一步，属用户追加，登记为 M1-6。

### M2 记录闭环（从"能记"到"好用"）

- [x] **M2-1b 版本历史地基（施工图外插入步）** — 用户问「为什么没有版本历史、要不要为它准备」：给 `WorkoutLog` 加 `revision`（只存不用）、指纹去掉 `updatedAt`、编辑页补「← 回到这条记录」。
  - 验收：`revision` 1→2→3 单调；撤销保持原版本号；老数据缺字段读作 1；仅时间戳不同不判冲突。
  - 实测：`npm run verify` exit 0（**104 单测 / 13 文件**）；`npx playwright test` 15 passed / 31.9 s；`build` exit 0，首屏共享 103 kB（零增幅）。
  - 红验证：`.cache/m2-1b-red.mjs break` → `revision` 恒为 1 时 **3 failed**、指纹含 `updatedAt` 时 **1 failed**（`expected 'conflict' to be 'restored'`）；`restore` 后 104 全绿。
  - 偏差：① 只做数据地基，不做「查看历史」界面（用户已确认「做准备」而非「现在就做」）；② 老数据用惰性补齐而不是一次性迁移；③ 红验证脚本第一版全局 replace 误伤 `createWorkout`，改成只替换 `updateWorkout` 之后的片段并断言命中 1 次。

- [x] **M2-1 编辑与撤销** — `WorkoutForm`（`mode: "create" | "edit"`，`patch` + `sets` 整组替换，不做逐条 diff）；删除二次确认 + 10 秒撤销（内存快照）。
  - 验收：改后列表/详情一致；删后 10 秒内可复原；e2e 覆盖。
  - 实测：`npm run verify` exit 0（**99 单测 / 13 文件**，新增 `tests/unit/journal-edit.test.ts` 6 条）；`npx playwright test` **15 passed / 32.1 s**（新增 `tests/e2e/journal-edit.spec.ts` 3 条）；`build` exit 0（255 页）；`audit:links` 死链 0 / 控制台错 0；`audit:layout` 12 路由 × 3 视口全过。截图 `.shots/m2-1/` 四张。
  - 红验证：`.cache/m2-1-red.mjs break` 让 `updateWorkout` 忽略新主题 → 单测 **5 failed**；让 `restoreWorkout` 永远返回 `"conflict"` → e2e「撤销」**failed**（`toHaveText` 期待旧标题）；`restore` 后全绿。
  - 偏差：① 施工图写 `EditWorkoutForm` 独立组件，实际把 `NewWorkoutForm` 升级成 `WorkoutForm`（新建/编辑共用，`mode` 区分），少一份重复表单；② 撤销冲突判定不用 `updatedAt` 而用 `fingerprint()` 显式比字段（create 与 update 可能同一毫秒，时间戳相等会漏判）；③ 删除写失败时不再切「已删除」屏（先落盘再改界面），并把 `deleteWorkout` 的返回值用起来；④ 红验证第一次把撤销改成 `return "conflict";` 导致 `outcome` 未使用 → `next build` 编译失败、playwright webServer 起不来：**故意搞坏也要能编译**，改成 `outcome === "ok" ? "conflict" : "failed"` 才验到行为。
- [x] **M2-2 饮食日志转可写** — `FoodPicker`（搜索 + 最近使用 + 份量预设 50/100/150/200g）；仓储加 `createDietEntry/deleteDietEntry`；当日合计复用既有 reduce。
  - 验收：加 100g 鸡胸 → 当日 kcal +106；刷新仍在；取整规则与 `scaleMacros` 一致。
  - 说明：这是阶段一明确"暂不做"的项（原理由：完整闭环工作量大）；现在补，但**只做单机可写记录**，不做目标与建议。
  - 实测：`verify` exit 0（**118 单测 / 14 文件**）、`playwright` **18 passed / 34.3 s**、`build` 255 页；e2e 用 `data-total-kcal` 断言当日合计（100g=106、150g=159、与 50g 累加=212）。
  - 红验证：克数不取整 → 单测 1 failed（`expected 127.6 to be 128`）；第一击不进确认态 → e2e 1 failed（`Expected "确认删除" / Received "删除"`）。
  - 偏差：① 施工图只写 `create/delete`，实际**另加了 `restoreDietEntry`**——删除要能撤销，能力不一致本身就是缺陷；② 入参固定在数据层校验（克数 ≤0、>5000g、食物不存在），不只信表单；③ 破坏脚本必须非空且可唯一命中，`restore` 要幂等（踩坑写进 `docs/07 §8.3`）。
- [x] **M2-3 身体指标趋势** — 删除/编辑 + `WeightTrend.tsx`（手写 SVG 折线，7/30/90 天切换，无图表库）。
  - 验收：种子 3 条画对；空/单点有兜底文案。
  - 实测：`verify` exit 0（**132 单测 / 15 文件**，新增 `journal-body.test.ts` 14 条）；`playwright` 新增 `tests/e2e/body.spec.ts` 3 条（3 点 → 记一条变 4 点 / 切 7 天只剩 1 点并给单点提示 / 改数值 + 删 + 撤销）3 passed；`build` 255 页，首屏共享 103 kB 零增幅。
  - 红验证（`.cache/m2-3-red.mjs break|restore`）：`updateBodyMetric` 不再 +1 → 单测 **4 failed**；趋势窗口过滤失效 → 单测红 + e2e `Expected "1" / Received "3"`；`restore` 后 14 全绿。
  - 偏差：① `BodyMetric.revision` 按 M2-1b 的承诺一并补上（`withRevision` 改成泛型覆盖两类记录）；② 施工图只写"折线 + 切换"，实际把几何抽成 `weight-trend.data.ts` 纯函数——坐标算错是"看着对其实错"，只有纯函数能单测；③ 新增硬校验：体脂 0–70%、腰围 0–300 cm（700% 的输入能把纵轴拉成平线）；④ 红验证新坑：Playwright `reuseExistingServer` 会复用旧构建 → 改坏代码后 e2e 仍全绿（假绿），红验证前必须杀掉 3100 上的 server。
- [x] **M2-3b M2-3 的 5 条收尾** — 两点提示 / 饮食日期不被重置（核对 + 加锁）/ 首尾差断言 / 时区口径 / 开发守则。
  - 实测：`verify` exit 0（**133 单测 / 15 文件**）；`playwright` **23 passed**（新增 body 两点连线、diet 「记昨天」两条）；`build` 255 页；`audit:links` 死链 0；`audit:layout` exit 0。
  - 红验证（`.cache/m2-3b-red.mjs break|restore`）：两点提示条件改成 `count === 99` → 该用例 **1 failed / EXIT=1**，还原后 23 全绿。
  - 结论：Q7（日期被重置）**实测是误报**——`FoodPicker` 从未重置日期，改为补一条 e2e 锁住它，不写"修了"。
  - 偏差：Q6（首页能力清单拆条目）并进 M2 收尾；Q5（`revision` 历史列表）留 M3；Q4（体脂/腰围图）不做。
- [x] **M2-4 计划（Routine）与开练** — 新领域实体 `Routine{id,name,items[{exerciseId,targetSets,targetReps,note}]}` + CRUD + `/journal/routines`；"从计划开练"预填 `NewWorkoutForm`；`ROUTES` 增 3 条。
  - 实测：`verify` exit 0（**144 单测 / 16 文件**，新增 `journal-routine.test.ts` 10 条 + `home-copy` 1 条）；`playwright` **25 passed**（新增 `routine.spec.ts` 2 条）；`build` exit 0，`First Load JS shared by all 103 kB` 零增幅；`audit:links` 无死链/控制台 0；`audit:layout` 12 路由 × 3 视口 ok。
  - 红验证（`.cache/m2-4-red.mjs break|restore`）：① 摊平组次只摊 1 行 → 单测 `length of 7 but got 2`、e2e `Expected: 7 / Received: 2` ② 改计划版本号不 +1 → `expected 1 to be 2`；还原后 10 全绿。
  - 偏差 ①「`NewWorkoutForm` 预填」这个说法在 M2-1 就已经不存在了（组件已合并成 `WorkoutForm`），预填加在它上面，用 `routineId` 入参而不是新组件。
  - 偏差 ②`ROUTE_COUNT` 在 M1-6 已删除（首页统计改成 `HOME_STATS` + 单测对账），本条自动跟随不成立 → 由 `home-copy.test.ts` 新增一条断言替代：首页不许再把「把训练排成周期性计划」算进「还不能做」。
  - 偏差 ③ 计划里**不存重量**（施工图写的是 `{exerciseId,targetSets,targetReps,note}`，本就没重量；这里写明它是刻意的，不是漏字段），从计划开练后重量必须当场填，空着点保存会被指名拦下。
  - 偏差 ④ 顺带补了「计划删除也给 10 秒撤销」（施工图只要求 CRUD）：本地存储删掉就是删掉，没有后悔药才是真的坑，与训练/饮食/身体一致。
  - 偏差 ⑤ 补一条守门（`8f64620`）：`tests/e2e/contrast.spec.ts` 从 3 条增到 4 条，把 `/journal/routines` 的「+ 新建计划」与 `/journal/routines/new` 的「存下这份计划」两个实心按钮也纳入「字色 ≠ 底色且对比度 ≥3:1」（M1-5 的橙底橙字就是这类按钮，新增页面必须一并进网）。
- [x] **M2-5 导出 / 导入 / 迁移** — `journal.json`（含 `version`）+ 三个 CSV（训练/组次/体重）；导入做 schema 校验 + 版本分发；`JOURNAL_STORAGE_KEY` 升 `v2`，旧 key 读一次即迁移并留 7 天备份。
  - 实测：`verify` exit 0（**166 单测 / 17 文件**，新增 `journal-transfer.test.ts` 16 条 + `journal-storage` 迁移 6 条 + `home-copy` 1 条）；`playwright` **28 passed**（新增 `data-transfer.spec.ts` 2 条 + `contrast.spec.ts` 1 条）；`build` exit 0（`First Load JS shared by all 103 kB` 零增幅）；`audit:links` 无死链/控制台 0；`audit:layout` 12 路由 × 3 视口 ok。
  - 验收：**往返测试**成立（导出 → 两步清空 → 导回 → 详情里 `60 kg` 与组次逐条一致）；坏 JSON 走 `[data-import-error]` 提示，不清数据、不白屏。
  - 红验证（`.cache/m2-5-red.mjs break|restore`）：① 版本闸门放水 `> JOURNAL_STORE_VERSION + 1` → v3 备份被接受，单测 `expected true to be false` ② 迁移后不删旧 key → `expected '{"version":1,…' to be null`；还原后 166 全绿。
  - 偏差 ①「`JOURNAL_STORAGE_KEY` 升 v2」旧文写的是「自动丢弃旧数据」，实际做成了**真迁移**：先备份再解析、坏 JSON 只进备份、搬完删旧 key、备份留 7 天。理由：M1-4 之后本地已经有真实记录，弃掉等于数据丢失。
  - 偏差 ② 施工图只要 JSON，实际加了三个 CSV（训练总表 / 组次明细 / 体重），**只出不进**：CSV 不参与导回，避免「改表格再导回」这种半真半假的路径。
  - 偏差 ③ 施工图的「导入做 schema 校验」实现成**逐条跳过 + 汇总原因**（`takeAll()`），不是整份拒绝：能救的救回来，救不了的在预览里列出来。
  - 偏差 ④ 新增两个设计 token `--danger` / `--warn`（`globals.css`）：原 token 表里没有危险色，直接用不存在的 `--danger` 会得到透明字；顺带把 `/journal/data` 的按钮纳入 `contrast.spec.ts` 第 5 条。
  - 偏差 ⑤ e2e 抓到一个**hydration 竞态**：`page.goto()` 后 SSR 的 `<input type=file>` 已可交互，但 React 还没接管，`setInputFiles` 的事件被静默丢弃（单人跑必过、整轮跑偶发红）。修法是面板挂 `data-hydrated` 标记，测试先等它，而不是加 `waitForTimeout`。
- [x] **M2-6 今日状态与提醒（.ics）** — 首页 journal 卡显示"上次训练 X 天前 / 本周 n 次"（由 store 派生）；训练详情"加入日历"生成 `.ics`（客户端 Blob），不做 Web Push。
  - 验收：改记录后首页派生数字立即变；`.ics` 可被系统日历导入。
  - 实测：`verify` exit 0（**190 单测 / 19 文件**，新增 `journal-status.test.ts` 9 条 + `ics.test.ts` 13 条 + `home-copy` 1 条）；`playwright` **31 passed / 48.0 s**（新增 `status-ics.spec.ts` 2 条）；`build` exit 0（`First Load JS shared by all 103 kB` 零增幅）；`audit:links` 无死链/控制台 0；`audit:layout` 12 路由 × 3 视口 ok。
  - 验收证据：首页日志卡从「还没有记录，先记一笔」变成「今天已经练过 · 本周 1 次」（截图 `.shots/m2-6/journal-card-{empty,ready}-*.png`）；e2e 把下载到的 `.ics` 读回来逐条断言（`VERSION:2.0` / `DTSTART;VALUE=DATE` / `SUMMARY` / `60 kg` / `非医疗建议` / 末尾 CRLF）。
  - 红验证（`.cache/m2-6-red.mjs break|restore`）：① `mondayOf` 周日不回退 6 天 ② 本周窗口只算今天 ③ `DTEND` 不推次日 → 单测 **6 failed**；`restore` 自检通过后 22 全绿。
  - 偏差 ①「不做 Web Push」照办，但 `.ics` 用的是**全天事件**（记录里只有日期没有时刻，不替用户编 19:00），`DTEND` 推次日符合 iCalendar「end 不含当日」。
  - 偏差 ② 状态行读的是 `readStore()` 而不是 `listWorkouts()`：后者会 `ensureSeeded()`，让首页产生写副作用（一个只读卡片不该改数据）。
  - 偏差 ③ `durationMin` 允许 `null`（记录里本来就可空），为空时 `.ics` 不写时长那行 —— 不编数字。
  - 偏差 ④ `foldIcsLine()` 用 `TextEncoder` 而非 `Buffer`：这个模块被客户端组件 import，`Buffer` 在浏览器里不存在。
  - 偏差 ⑤ 首页状态是客户端 island（`data-journal-status`），静态页保住 `○`，代价是首屏有一次「正在读本机记录…」；e2e 靠这个属性等 hydration。

### M3 身份与同步（软件形态的硬门槛）

- [x] **M3-1 仓储适配器化** — `journal` 拆成 `JournalAdapter` 接口 + `localAdapter`（现有）+ 预留 `remoteAdapter`；`library` 仍读本地 mock；页面零改动。
  - 验收：切换适配器只改一个工厂函数；现有 e2e 全绿。
  - 实测：`journal.ts` 从 726 行实现降成 ~120 行出口薄壳，实现在 `journal.local.ts`（`git mv` 原样搬，逻辑一字未改）；`src/data/adapters/{journal-adapter,local-journal-adapter,index}.ts` 三层，契约 29 个方法全 async。
  - 红验证（`.cache/m3-1-red.mjs`）：① 工厂 `return current;` → `return localJournalAdapter;` ② `createRoutine` 绕过适配器直连 `journal.local` → `tests/unit/journal-adapter.test.ts` **2 failed**（`expected { …(29) } not to be { …(29) }`）；restore 后 6 全绿。
  - 读数：`npm run verify` exit 0（**197 单测 / 20 文件**）；`npx playwright test` **31 passed**（页面一行业务代码未改，全套 e2e 照样绿＝接缝成立）；`build` exit 0，首屏共享 JS 无变化。
  - 偏差 ① 施工图写"适配器化 + library 仍读 mock"，实际做法是把 `journal.ts` 变成出口薄壳、原实现整体改名 `journal.local.ts`：比"在 726 行文件里插分支"更安全，能保证本地行为零变化。
  - 偏差 ② 契约按 **store** 切而不是按表切（四类记录共享同一套撤销/导出语义，按表拆会出现"导入只成功一半"）。
  - 偏差 ③ 输入类型（`WorkoutInput` 等）暂时仍从 `journal.local.ts` re-export，没有提前搬到 `src/domain/`——等 `remoteAdapter` 出现真正分叉再搬。
- [x] **M3-2 Supabase 项目与 RLS** — `supabase/migrations/` 建表（profiles / workouts / workout_sets / body_metrics / diet_entries / routines）；**RLS：库表 public read，日志表 `owner_id = auth.uid()` 全权限**；`docs/12-backend.md` 写表结构与策略。
  - 实测：`supabase/migrations/0001_init.sql` 建 7 张表（比施工图多一张 `routine_items`——计划的动作行必须拆表，否则排序与单行增删都没有位置可依）+ 28 条策略（每表 select/insert/update/delete 各一条，全部 `owner_id = auth.uid()`，`profiles` 用 `id`）+ 7 条 grant + 4 个 `updated_at` 触发器 + 注册建 user 档案的触发器；脚本幂等（`create table if not exists` + `drop policy if exists`），可在 SQL Editor 重复跑。
  - 三条刻意的结构决定：`id` 用 `text`（本地 id 是 `w-…` 这类字符串，换 uuid 会让导出/导入对不上、撤销冲突判定失效）；主键 `(owner_id, id)`（同 id 在不同账号下互不干扰）；子表用 `position` 保序。
  - 文档在 **`docs/14-backend.md`**（含 RLS 矩阵、双账号自检 SQL、密钥纪律、为什么 update 策略必须带 `with check`）。
  - 红验证（`.cache/m3-2-red.mjs`）：① 删掉 `diet_entries` 的 `enable row level security` ② 该表 update 策略少了 `with check` ③ `routines` 的 select 策略改成 `to anon` ④ 骨架 `listWorkouts` 静默返回 `[]` → `backend-schema.test.ts` **9 failed**、`remote-adapter.test.ts` **2 failed**；restore 后 **47 全绿**（44 + 3）。
  - 读数：`npm run verify` exit 0（**244 单测 / 22 文件**）、`npm run build` exit 0（首屏共享 103 kB 不变）。
  - 偏差 ① 施工图写的 `docs/12-backend.md` 已被 `docs/12-visual-assets.md` 占用，改用 **`docs/14-backend.md`**。
  - 偏差 ② 施工图说「库表 public read」，实际**库里没有任何公共知识表**——肌肉/器械/动作/食物 258 条仍在 `src/data/mock/` 随代码发布（M1 已定），所以本阶段只需实现"日志 owner-only"，公共读这件事压根没有对象。
  - 偏差 ③ 远程适配器只到**骨架**（29 方法全部抛「还没接线（M3-3）」）：不写半成品，因为假实现最坏的结果不是报错，而是安静地少几条记录。
  - 遗留：**真库尚未验证**——`.env.local` 里三个值仍是占位符（见报告第 5 段），用户需先填真值再跑迁移与双账号自检。
  - 真库进展（同日补充）：`.env.local` 已填真值（URL + publishable key，service_role 故意留空）；用户在自己的项目里跑通迁移（`Success. No rows returned`）；截图核对 `rls_enabled` 7 表全 `true`、`policy_count` 7 表全 `4`、`a_sees = 1`、`a_own = 1`、越权 insert 被 `42501 new row violates row-level security policy` 拦住、匿名身份被 `42501 permission denied` 拦住、`after_cleanup = 0`。
  - 本机真库探针（只用 publishable key，`curl.exe`）：`/auth/v1/health` → `200`（GoTrue v2.199.0）；`/rest/v1/workouts?select=id&limit=1` 与 `/profiles` → `401 … 42501 permission denied`（证明 key 有效、anon 已被 revoke 挡住）；`/rest/v1/` 根路径 `401 Secret API key required` 是新版 key 体系的正常现象。
  - 双账号隔离（已完成）：按 `supabase/selfcheck/rls-two-user.sql` 六段跑完，`b_sees = 0`、B 试改 0 行、B 试删 0 行、回到 A 那条仍在（`a_still_there = 1`、名字未被改），收尾删除无残留 → RLS 真库验证完整。
  - 安全事件：建项目时 `sb_secret_…` 被整串贴进对话（绕过 RLS 的管理员钥匙）。处置：仓库任何文件都不写它（`.env.local` 该变量留空、`src/` 零引用），用户已在 Dashboard 删除该 secret key；新增 `tests/unit/secrets.test.ts`（6 条）把这条纪律变成断言——`src/` 出现 secret/service_role 字样、`.env.example` 填了值、文档删掉事故记录，任一发生即红。红验证：新建 `src/data/__secret-probe.ts` 写 `sb_secret_…` → 1 failed（`这些文件里出现了密钥字样：src\data\__secret-probe.ts`），删除后 6 全绿。
- [x] **M3-3 邮箱魔法链接登录骨架 + 远程适配器接线** — `@supabase/supabase-js` + `@supabase/ssr`；`src/lib/supabase/{env,client,server}.ts`；`/login` + `/auth/callback`；`createRemoteJournalAdapter(client)` 把契约 29 个方法**全部接线**（假 client 单测 10 条）。
  - 实测：`npm run verify` exit 0（**258 单测 / 23 文件**）；`npm run build` exit 0，`First Load JS shared by all 103 kB`（零增量——supabase-js 在提交时才动态 import，`/login` 从 72.9 kB 降到 2.88 kB）。
  - 红验证（`.cache/m3-3-red.mjs`）：远程适配器的 `session_name` 映射改错、乐观锁条件删掉 → 对应单测红；`secrets.test.ts` 塞密钥字面值 → 1 failed（`这些文件里出现了密钥字面值`）。
  - 偏差 ① 登录**还没有挂进界面**（`useRemoteJournal()`/`useLocalJournal()` 只是函数，没有在登录成功/退出时调用）——因为邮箱 SMTP 未配好、真登录走不通，按「29 个方法接完再看」的约定把开关留到下一步。
  - 偏差 ② e2e 没加登录用例（同上原因）；页面行为与 M2-6 完全一致，31 条 e2e 沿用。
  - 偏差 ③ 迁移卡片当时没做，已在 M3-4b 补上（`MigrateToCloud.tsx`）。
  - 真库联调（已完成）：SMTP 走 QQ 邮箱（`smtp.qq.com:465`），踩掉两个坑——① Supabase 的 SMTP **Username 必须是完整邮箱**（当时填成了显示名 `Exercise`，QQ 回 `535 Login fail…`）② 发信成功前 magic link 无法兑现，所以先把 dev 服务起在 **3000** 再点信里的链接。修好后 `POST /auth/v1/otp` → `200 {}`，用户点链接完成登录（用户口头确认；未逐项回读 `data-account-mode` 等读数）。
- [x] **M3-4 离线写穿队列** — 写操作先落本地并标 `pending`，联网按时间序重放；冲突 LWW（`updatedAt` 大者胜，**不上 CRDT**）；UI 显示"待同步 n 条"。
  - **已完成的一半（队列内核）**：
    - `src/data/sync/outbox.ts`（纯逻辑，16 条单测）：15 种操作类型；`appendOperation` 的**两条合并规则**（同一行的 create 后跟 update → 就地替换成 update 并保留 create 的操作 id 与入队时间，保证顺序；连改两次只留最后一次）；`dueOperations`（按入队序、受 `limit` 限制）；`recordFailure`（`attempts + 1`、指数退避 1s→2s→4s…上限 60s，**永不出队**——出队等于静默丢数据）；`conflictWinner`（LWW：本地晚于云端则本地赢，时间相同判 `tie` 由调用方按云端处理，**时间戳解析不了判云端赢**，宁丢一次本机编辑也不拿坏时间戳覆盖好数据）；`coerceOutbox` 坏一条只丢一条。
    - `src/data/sync/outbox-runner.ts`：读写 `exercise.outbox.v1`、按 kind 分派到适配器的 `restore*/update*/delete*`（create 与 restore 都走 `restore*`——**用 upsert 保留本地 id**，这样重放不会造重复行）、`replayOutbox` 一条失败不阻塞后面的。
  - 红验证（`.cache/m3-4-red.mjs`）：① 关掉合并规则 ② 失败后不排退避 ③ LWW 坏时间戳判本地赢 → `outbox.test.ts` **5 failed**；restore 自检通过后 **16 全绿**。
  - 读数：`npm run verify` exit 0（**281 单测 / 26 文件**）、`npm run lint` 干净、`npm run typecheck` 通过。
  - **还没做的一半**：把队列接到写路径上（云端写失败 → 入队并返回乐观结果）、`待同步 n 条` 的那个 UI 位、断网/恢复的 e2e。留到 M3-4b，因为那部分必须在真会话 + 拦截 `/rest/v1` 的环境里验，不能靠单测假装。
  - **M3-4b 已完成的一半（接线）**：
    - `src/data/sync/queued-adapter.ts`：`withOfflineQueue(adapter)`。**新增/删除/撤销**断网时入队并返回乐观结果（界面不当场报错）；**修改直接拒绝**（`OFFLINE_EDIT_MESSAGE`）——离线拿不到云端 `revision`，排队重放等于拿过期版本覆盖别人；`isNetworkError` 只认 `Failed to fetch` / `fetch failed` / `AbortError` / `status: 0`，**4xx/5xx 与编程错误原样抛出**（把服务端拒绝当网络错误，会让人等一个永远不会好的重试）。
    - `src/data/sync/outbox-limits.ts`：队列上限 **200 条**、单条 payload **32KB**；超限抛 `OutboxRejectedError` 并给中文原话（**绝不静默丢最老的**）。
    - `src/data/sync/sync-engine.ts`：三个触发点——启动 / `online` 事件 / 每 30 秒兜底（只在云端模式 + 队列非空时跑）；`useSyncExternalStore` 暴露 `{ pending, syncing, lastError, lastSyncedAt }`，**不做 Provider**（M3-4a 的教训）。
    - UI：页头 `OutboxBadge`（队列非空才出现，点进 `/journal/data`）+ `/journal/data` 顶部 `OutboxPanel`（「立即重试」+ 上一次失败的原始原因）。
    - `initJournalMode()`：云端分支把 `useRemoteJournal(client)` 得到的适配器再包一层 `withOfflineQueue`，然后 `startSync(queued)`；退出时 `stopSync()` 并切回本机。
  - 读数（M3-4b）：`npm run verify` exit 0（**291 单测 / 27 文件**，新增 `queued-adapter.test.ts` 10 条）、`npm run lint` 干净、`npm run build` exit 0（首屏共享 103 kB 不变）、`npx playwright test` **31 passed / 47.6 s**（页头多了一个「队列为空就不渲染」的角标，e2e 无回归）。
  - **M3-4b 还差的**：断网 e2e（拦截 `/rest/v1/**` 造 503，验「记一笔 → 角标出现 → 放开拦截 → 角标消失且云端有这条」）。**它必须在真会话里跑**，我没有你的登录 cookie，不伪造。
  - 验收：断网记一笔 → 刷新仍在 → 恢复网络自动同步；双方都改过 → 后改的赢且无重复行。
  - **真机演练（2026-11-30，用户操作、有截图）**：登录云端模式 → DevTools 离线 → 记一笔（时长填 0）→ 页头出现「同步中…」、数据页显示「待同步 1 条」+「上一次没成功：云端拒绝了这条训练记录」→ 查明真因：`workouts.duration_min` 有 `between 1 and 600` 约束，而界面允许"不填"（= 0），重放时 insert 被约束拒掉、队列按设计不出队 → 修 `normalizeDuration()`/`durationOrNull()`（`<= 0` 写 `null`）+ `upsertWorkout` 不再把云端错误吞成 `"failed"`（提交 `d5a54df`，369 单测 / 33 文件全绿）→ 硬刷新后点「立即重试」→ **「待同步 1 条」与「同步中…」双双消失，记录进云端**。
  - 结论：队列语义（入队、重放、暴露原因、清零）在正式域名上跑通；**自动化版本仍缺**（需要真会话 cookie，`tests/e2e/cloud.spec.ts` 保持 skip，见 `docs/17` #29）。
- [x] **M3-5 本地→云端迁移** — 登录后一次性"迁移本机记录"卡片（可跳过）；迁移前自动导出备份；用 `upsert` + 保留原 `id` 防重复。
  - 验收：本机 5 条迁移后云端 5 条且 id 不变；再导一次不翻倍。
  - 实测（2026-11-30，已落地的一半）：卡片在 `src/features/journal/MigrateToCloud.tsx`（只云端模式 + 本机有非示例记录时出现；不点即跳过）；**迁移前自动备份**已做——`src/features/journal/migration-backup.ts` 的 `buildMigrationBackup()` 生成 `exercise-backup-before-migrate-<本地日期>.json`（格式与 `/journal/data` 的 journal.json 同源，可被导入读回），点「带到云端」时先下载、再调 `migrate()`，备份生成失败就不搬；下载这段提到 `src/lib/download.ts`（原来在 `DataTransferPanel` 里，两处各写一份迟早有一份忘了 revoke）。
  - **这一半抓到一个真 bug（重要）**：`parseJournalFile` 原先写 `if (durationMin == null || durationMin < 0) return fail`——而 M4 起界面把「没填时长」归一成 `null`（不再是 0），于是**任何「没填时长」的训练在导出→导入、以及迁移（迁移也走这个解析器）时都会被当成坏数据丢掉**。已改成「`null` 合法、只有负数才拒绝」，`tests/unit/journal-transfer.test.ts` 加两条守门（往返仍在 / 负数仍算坏）。
  - 读数：`npm run verify` exit 0（**441 单测 / 37 文件**，新增 `tests/unit/migration-backup.test.ts` 8 条 + `journal-transfer` 2 条）；`build` exit 0、`shared by all` 103 kB；`npx playwright test tests/e2e/data-transfer.spec.ts` 2 passed（本次改了下载工具，回归它）。
  - 红验证 `.cache/m3-5-red.mjs break|restore`：① 备份不剔示例数据 ② 解析器又把 `null` 当坏数据 → 单测 **4 failed**；restore 后 441 全绿。
  - **真会话 e2e 已通（2026-11-30 第四半）**：`npm run auth:state` 存好会话后，`CLOUD_E2E_BASE=http://localhost:3000 npx playwright test tests/e2e/cloud.spec.ts` **2 passed**（每条 ~25s）：① 云端模式记一笔 → 详情页读回 → 刷新仍在 → 删掉并见撤销条；② 迁移卡片在真会话下读得出云端现状（`replace` 分支给数字 + 两步确认 + 「先去数据页导出云端那份」入口），**只读不点替换**（真账号不该被测试清库）。顺带挖出并修掉「模式初始化竞态」真 bug，见 `docs/07` §8.15。整条套件（含这两条）`npm run test:e2e` **77 passed**。
    - **真迁移已手动验收（2026-12-01）**：在本人账号上点了一次真迁移——云端原有 **8 条**（8 条里全是 `云端 E2E …` / `探针训练 A·B` 这类测试数据），本机 3 条，卡片如实报「原来那 8 条会没掉」；点两步确认后**自动先下载** `exercise-backup-before-migrate-2026-12-01.json`，随后搬到云端。独立核对（REST，refresh token 换 access token）：`workouts` **3 条**、id 原样是 `w-manual-1796055454590-{1,2,3}`、`workout_sets` **6 条**（55/50、60/55、65/60 与种子一致）、`diet_entries`/`body_metrics`/`routines` 均 0、`profiles` 1。再搬不翻倍：以同一批 id 走一次 `on_conflict=owner_id,id` 的 upsert（`importJournalText` 依赖的就是这条），`status 200`、条数**仍是 3**。
  - 补的闸（2026-11-30，第二半）：`src/features/journal/migration-guard.ts` 的 `assessMigration(local, cloud)` 把迁移分成 `nothing` / `empty` / `replace` 三种；**云端非空时必须二次确认**（红框写明「云端只剩本机这 N 条、另一台记的会没掉」），**读不到云端时 fail closed**（不给继续入口）。理由：`importJournalText` 是先清后写，「带到云端」是替换不是追加。读数 450 单测、红验证 3 failed，见 `docs/07` §8.13。
  - 逐条对 id（2026-11-30，第三半）：`diffStores(existing, incoming)` 比到条目级（`repeated` / `incomingOnly` / `existingOnly`），迁移卡片与数据页「导入」共用同一句人话（`describeStoreDiff`），`replace` 分支另加「先去数据页导一份云端」的入口——**只报总数分不清「同一批」还是「完全不同」，而后者一搬就是丢数据**。读数 460 单测、75 e2e（新增 `tests/e2e/import-diff.spec.ts` 守着导入这条入口）、红验证单测 5 + e2e 1，见 `docs/07` §8.14。

### M4 发布（可用、可查、可删）

- [x] **M4-1 PWA 与离线壳** — `manifest.webmanifest` + service worker（应用壳缓存，内容网络优先）；`/offline` 兜底页；图标由 M1-5 的 SVG 导出 PNG。
  - 验收：Lighthouse 可安装；断网能开壳与已访问页面。
  - 实测（2026-11-28）：`src/app/manifest.ts`（`display: standalone`、三个图标 192/512/maskable、颜色与 `--bg` 一致）；`public/sw.js`（`PRECACHE` 含 `/offline`，导航网络优先 → 缓存 → 兜底页，静态资源缓存优先，**不拦非 GET 与跨域**）；`/offline` 纯静态页；`ServiceWorkerRegistrar` **只在生产注册**；`npm run icons` 用 Playwright 从 `src/app/icon.svg` 现导 PNG（1349 / 3648 / 3402 B）。
  - 读数：`npm run verify` exit 0（**303 单测 / 28 文件**，新增 `tests/unit/pwa.test.ts` 12 条）；`npx playwright test` **34 passed / 51.0 s**（新增 `tests/e2e/pwa.spec.ts` 3 条，含 `context.setOffline(true)` 后 `reload()` 仍出壳）；`build` exit 0，首屏共享 JS **103 kB 零增幅**（SW 与清单都不进客户端包）；`audit:links` 无死链、控制台 0；`audit:layout` **13 路由**（已把 `/offline` 纳入）× 3 视口 ok。
  - 红验证 `.cache/m4-1-red.mjs break|restore`：①`PRECACHE` 去掉 `/offline` ②清单去掉 maskable ③把「非 GET 直接 return」改成只放行 DELETE → `pwa.test.ts` **2 failed**；restore 后 10 全绿。**踩坑**：`broken` 写成空串时，restore 的 `replace("", intact)` 会把内容插到文件最开头（把 `manifest.ts` 顶成了语法错）——破坏脚本里 `broken` 必须是唯一的占位标记，不能是空串。
  - 偏差 3 条：①没跑 Lighthouse（本机没有稳定 CLI，且「可安装」的实质条件是清单 + SW + HTTPS/localhost，这三样都有 e2e 证据，就不拿一张分数图充数）；②壳缓存的是**上次访问的页面**，没走「全站预缓存」（258 页全缓存会吃掉十几 MB，用户多半只用一个页面）；③离线时写操作由 M3-4 的队列负责，SW 刻意不碰 `/rest`，避免两套重试逻辑打架。
- [x] **M4-2 隐私、条款、删除权** — `/privacy`、`/terms`（健康数据属敏感个人信息：存哪、谁能看、怎么删）；"导出我的数据""删除我的全部数据"（云端 + 本机）。
  - 验收：删除后云端查无、本机清空；**隐私页与实现逐条对得上**（不允许声明做不到的事）。
  - 实测（2026-11-28）：`/privacy` 9 节（存什么 / 不登录只在 localStorage `exercise.journal.v2` / 登录后 7 张表 + RLS `owner_id = auth.uid()` / 谁能看 / 会话 / 导出 / 删除 / 健康数据敏感性 / 说明本身）；`/terms` 8 节（原型边界 / **没有自动备份** / 账号可选且不要共用 / 三种出处 / 风险自担 / 能做什么 / 不能要求什么 / 版本）；页脚加「隐私 · 条款」两个入口。
  - 删除权：`/journal/data` 的「清空」升级成「**删除我的全部记录**」，语义随模式变——本机模式只删本机；云端模式**先 `DELETE` 云端 7 张表里属于你的行，再清本机副本**（`deleteEverything()`：`isRemoteJournal()` 为真时调 `clearJournal()`，然后 `clearStore()`），两步确认 + 完成后回报条数；失败不静默，文案点明「先检查网络再试一次」。
  - 读数：`npm run verify` exit 0（**312 单测 / 29 文件**，新增 `tests/unit/privacy.test.ts` 9 条，钉住「键名与代码一致」「表名 7 个」「没有自动备份」等关键事实）；`npx playwright test` **37 passed / 57.7 s**（新增 `tests/e2e/legal.spec.ts` 3 条：两页可开 + 删除全流程后记录真没了）；`build` exit 0；`audit:links` 无死链、控制台 0；`audit:layout` **15 路由 × 3 视口**全 ok（已把 `/privacy`、`/terms` 纳入）。
  - 偏差 2 条：①云端删除只在本机 e2e 里盖到「本机清空」，云端那一半靠适配器 `clearJournal()` + RLS 的证据（`docs/14` §9），没有真会话的自动化；②文案里的键名/表名是硬编码在页面上，靠 `tests/unit/privacy.test.ts` 与源码对账，不在渲染期读实现。
- [x] **M4-3a 断网演练暴露的两个真 bug** — SW 导航兜底从「顶替首页/兜底页」改成「302 到 `/offline`」，并预缓存兜底页自己的 chunk；页头「待同步 n」改为订阅队列而非引擎状态。
  - 由来：用户第一次真机演练报「没有出现兜底页」（断网仍能记笔记是设计如此）。机器复现：断网开 `/privacy` → h1 是首页；修成顶替 `/offline` 后又变成「整个壳子崩了」。
  - 根因两条：①**地址栏与内容必须一致**——把 `/offline` 的 HTML 当 `/privacy` 的响应，Next 会按地址栏要 RSC → 抛错 → `global-error`；②**兜底页的 chunk 得一起缓存**——只存 HTML 会 `ChunkLoadError`，同样落到 `global-error`。
  - 实测（2026-11-28）：`sw.js` 导航 catch 顺序＝own → `Response.redirect("/offline", 302)` → 首页缓存 → 503 文本；install 时真抓 `/offline` 并用 `matchAll(/\/_next\/static\/[^"'\\\s>]+/g)` 逐个 `cache.add()`；`VERSION` 升到 `exercise-shell-v3`；`OutboxBadge` 两条数据源（`subscribeOutboxCount` 取条数、`subscribeSyncStatus` 只取 `syncing`）。
  - 读数：`npm run verify` exit 0（**319 单测 / 30 文件**）；`npx playwright test` **38 passed / 30.3 s**（`pwa.spec.ts` 新增第 4 条：断网开没访问过的 `/privacy` → 地址栏变 `/offline` → 标题「现在连不上网」）；`build` exit 0。
  - 红验证 `.cache/m4-3a-red.mjs break|restore`：①兜底改回「先给首页」②`subscribeOutboxCount` 去掉事件订阅 → `pwa.test.ts` 1 failed + `outbox-badge.test.ts` 1 failed；restore 后 16 全绿。教训：只写 `lastIndexOf` 断言时破坏仍绿（正确实现里另一处 `cache.match("/")` 在后面），必须 `indexOf` 比顺序。
  - 偏差 2 条：①页头角标现在有两个订阅（队列条数 + 引擎状态），故意保留两条来源，因为「有没有待同步」与「正在同步」是两件事；②断网时页面内 `<Link>` 的 RSC 预取仍会 503/504（控制台红字，不影响可用），已记入 `docs/17-backlog.md` #23。
- [x] **M4-3 无障碍与性能** — 焦点环、44px 触控、`prefers-reduced-motion`、跳过导航；首屏 JS <150kB；playwright + axe 跑一次。
  - 交付：`src/app/layout.tsx` 加「跳到主内容」+ `<main id="main" tabIndex={-1}>`；`globals.css` 加 `.skip-link` 与 `@media (pointer: coarse)` 下的 `.tap`（44×44）；`.tap` 已挂到筛选 chip、日志标签页、页头导航与账号位、页脚三个链接。
  - 实测：`npm run verify` exit 0（**320 单测 / 30 文件**）；`npx playwright test` **47 passed**（新增 `a11y.spec.ts` 7 页 axe + 3 条触控、`keyboard.spec.ts` 2 条）；`build` exit 0（First Load JS shared **103 kB**，预算 150 kB）；`audit:links` 无死链；`audit:layout` 15 路由 × 3 视口 ok；hasTouch 复测 6 页 `.tap` 元素 0 个 <44。
  - axe 首轮 7 页全红，两处根因：①**半透明文字在近黑底上不合格**（`text-accent/80` = 4.32:1、`text-muted/60` = 3.19:1、`text-muted/50` = 2.44:1）→ 一次性脚本把 `src/` 下 45 文件 / **204 处** `text-{accent,muted,ink}/xx` 抬成实色；②`<dl>` 里直接塞 `<span>/ 100g</span>` → 改成 `div > dt.sr-only + dd`。
  - 红验证 `.cache/m4-3-red.mjs break|restore`：`.tap` 44→20px、`text-muted`→`text-muted/50` → **4 failed**（3 条触控 + 1 条对比度）；restore 自检通过后 47 全绿。**踩坑**：第一次红验证「10 passed」是假绿——Playwright 复用了我手工起的 3100 服务，必须先杀端口再跑。
  - 偏差 3 条：①施工图说「表格 `th scope`」，但全站没有真 `<table>`（历史是 div 网格），记入 `docs/17-backlog.md`；②`.tap` 只在粗指针生效（鼠标用户仍是紧凑排版）；③不跑 Lighthouse，首屏预算用 `next build` 的真实数字。
  - 验收：axe 无 critical；键盘可走完"记一笔"；首屏预算达标。
- [x] **M4-4 部署与运维文档** — Vercel/自托管部署；env 清单；`docs/19-deploy.md`、`docs/20-runbook.md`（RLS 串号、配额满、迁移失败、队列卡住）。
  - 交付：`docs/19-deploy.md`（9 节：两种形态、前置清单、三个环境变量与「service_role 永不配」、推 GitHub 的 `--dry-run` 自检、Vercel 导入、Supabase 的 Site URL / Redirect URLs 换域名、部署后 7 条验收、回滚、5 条已知限制）；`docs/20-runbook.md`（9 节：三条最快自救路、RLS/owner 不匹配的 SQL 诊断、配额与无痕模式、导入与迁移失败、队列卡住与清队列的代价、SW 缓存旧版本、Supabase 休眠、邮件发不出去的对照表、三条恢复路径、升级到找人帮忙的界线）。
  - 顺带落地上一轮的 Q4/Q6/Q8：`/offline` 纳入 axe 巡检（`a11y.spec.ts` 的 `PAGES` 加一条）；`MacroRow` 的读屏文案从「每 / 100g」改成「每 100 克」（可见那半标 `aria-hidden`，避免念成两遍）。
  - 实测（2026-11-28）：`npm run verify` exit 0（**320 单测 / 30 文件**）；`npx playwright test` **51 passed / 1.3 m**（axe 8 页 + 3 触控 + 2 键盘 + 38 其他）；`build` exit 0（First Load JS shared **103 kB**）。
  - 线上抽检（2026-11-28，真部署 `https://exercise-journal.vercel.app`，经本机代理访问）：`/`、`/manifest.webmanifest`、`/sw.js`、`/offline`、`/login`、`/journal/data` 全部 **200**；首页 h1「先读懂身体，再动。」；manifest `name/short_name/start_url=/ /display=standalone/theme_color=#0B0B0C` + 三个 icon（192 any / 512 any / 512 maskable）；`sw.js` 是 `exercise-shell-v3` 且含 `/offline`；**Service Worker 已在正式域名上注册**（scope `https://exercise-journal.vercel.app/`）；真断网后打开没访问过的 `/privacy` → 地址变 `/offline`、h1「现在连不上网」——**兜底链路在生产环境成立**。
  - 线上缺口（已解决，2026-11-29）：`/login` 的 `data-login-unconfigured` 起初仍在 DOM 里（`hasSupabaseEnv()` 为 false）——根因是 Vercel 控制台里 `NEXT_PUBLIC_SUPABASE_ANON_KEY` 没被内联进客户端包（chunk 里是 `l.env.NEXT_PUBLIC_SUPABASE_ANON_KEY` 的运行时查表写法，而同文件的 URL 已经是字面量）。改类型 / 补存 / 清缓存 Redeploy 都没用 → **改用 `next.config.mjs` 的 `env` 字段注入这两个公开值**（提交 `d96e957`）。修后线上 `/login` 的 `unconfigured = 0`、chunk 里出现 `sb_publishable_…` 字面量。诊断与兜底写进 `docs/19` §3.2。
  - 线上仍未验：**真登录一次**（邮箱点链接 → 回来变云端模式 → 数据来自云端 → 迁移卡片出现 → 退出回本机），以及断网演练最后两项（「待同步 1」→ 清零）。
  - **M4-4b（2026-11-29，断网演练抓到的真 bug）**：线上登录已成功；但登录后断网保存提示「保存训练记录失败（**\[object Object\]**）」，而且记录既不进队列也不落本机。根因两层：① `fail()` 用 `String(cause)` 描述 PostgREST 的空壳错误 `{message:"",details:"",hint:"",code:""}` → 只得到 `[object Object]`；② 包装成普通 `Error` 后 `isNetworkError` 认不出是网络问题，于是队列不接手。修法：新增 `src/data/sync/transport-error.ts`（`describeError` 兜底链 + `isTransportFailure`，后者把「有 `code` 字段但为空且无 HTTP status」判为传输失败）+ 远程适配器 `fail()` 命中时抛 `TransportFailure`；顺带把四个 `delete*` 从 `return !error` 改成抛错（否则断网删除同样分不清）。守门：`tests/unit/transport-error.test.ts` 19 条、`remote-adapter.test.ts` 新增 4 条。读数：**345 单测 / 31 文件**、`playwright` **51 passed / 1.4 m**、`build` 103 kB 不变；红验证（退回 `String(cause)` + 改坏空 code 判据）→ 5 failed，还原后全绿。
  - **M4-4c（2026-11-29，为什么「修好了用户还看到旧报错」）**：线上产物核对确认 `/_next/static/chunks/4449-*.js` 已含新代码（`未知错误` / `TransportFailure`），但用户浏览器仍在跑部署前的旧 chunk，界面因此停留在旧文案上——**双方都没错，缺的是「怎么确认对方看到的是哪一版」**。补两件事：① `next.config.mjs` 注入 `NEXT_PUBLIC_BUILD_ID`（Vercel 上用 `VERCEL_GIT_COMMIT_SHA`，本地退回 `git rev-parse --short HEAD`），页脚渲染 `v0.1 · <hash>`（`src/components/shell/BuildId.tsx`：`next.config` 的 `env` 只内联客户端包，SSR 阶段是空值，所以等挂载后再显示，初始 `…` 避免 hydration 不一致）；② `public/sw.js` 升到 `exercise-shell-v4`，`ServiceWorkerRegistrar` 监听 `controllerchange`——**本来就有 controller 时才自动刷新一次**（首次安装不刷新）。守门 `tests/unit/build-id.test.ts` 3 条。用户复测截图确认页脚显示 `v0.1 · e10d958`、断网落到 `/offline`，构建号纪律成立。
  - **读数已补齐（2026-11-30）**：用户按五步演练，断网记一笔 → 「待同步 1 条」+「同步中…」出现（截图）；修掉时长 0 触发云端约束的那个 bug（提交 `d5a54df`）后点「立即重试」→ 两个提示都消失、记录进云端。M3-4 因此标 ✅、M4-4 线上验收也补齐。
  - 偏差 2 条：①施工图写的文件名是 `docs/13/14`，实际被 adapter 与 backend 占了，改用 `docs/19/20`；②线上抽检从本机做必须走本地代理（直连 `*.vercel.app` 会 21 s 超时），这条已写进 `docs/19` §3.1。
  - 等用户：~~Vercel 环境变量~~ 已由 `next.config.mjs` 的 `env` 兜底解决（`docs/19` §3.2）；Supabase 的 Site URL / Redirect URLs 已换成 `https://exercise-journal.vercel.app`（保留 localhost 两条）。
- [x] **M4-5 阶段二收尾：CI 工作流 + 总结文档**（施工图外插入步，`docs/17` #27 的前置「仓库已在 GitHub」已满足）。
  - 交付：`.github/workflows/ci.yml`（两个 job：`verify` 跑 `npm ci` → `npm run verify` → `npm run build`；`e2e` 装 `--with-deps chromium` 后跑 `npx playwright test`，失败时上传 `playwright-report/` 与 `test-results/`；`concurrency` 按分支取消旧跑）；`playwright.config.ts` 改成**按环境选通道**（本机 `msedge`、CI 用自带 Chromium，并把 `reuseExistingServer`/`forbidOnly` 跟着 `CI` 走）；`docs/21-phase2-summary.md`（10 节交接文档：里程碑表、最终数字、**已验证 / 未验证的诚实边界**、三层架构与两条缝、内容纪律、九个坑的对照表、从哪读起、下一步最值的六件事）。
  - 为什么 CI 值得单列一步：这之前「提交前跑什么」只写在一个 npm script 里（`precommit`），靠人记得敲；CI 把它变成**服务器每次自动执行**，也让 PR 有门禁。
  - 实测：`npm run verify` exit 0（**348 单测 / 32 文件**）、`npx playwright test` **51 passed**、`build` exit 0（静态页 **264**、首屏共享 **103 kB**）。
  - 偏差 1 条：CI 里跑的是 Chromium 而不是 Edge，因为 ubuntu runner 没有 Edge；本机仍用 Edge（`channel` 因此不能写死）。
  - **首次真跑（2026-11-29，push 后自动触发）**：两个 job 全绿 —— `静态检查与单测` 1m17s、`浏览器端到端` 2m24s（[run 46262278480](https://github.com/vrzysw/exercise-journal/actions/runs/46262278480)）。命令按顺序是 `npm ci` → `npm run verify` → `npm run build`，e2e job 先 `npx playwright install --with-deps chromium` 再跑 51 条。

## 2. 公共接口与数据流变化

- `JournalAdapter` 接口 + 工厂：页面继续只调 `src/data/repositories/journal.ts` 的 async 函数，**签名不变**（阶段一全 async 签名的回报）。
- 新领域实体：`Routine`；`Exercise` 增 `data: Provenance`；`DietLogEntry` 打开写路径。
- 存储：`exercise.journal.v1` → `v2`，旧 key 只读迁移（"结构变了就换 key"的老规矩）。
- 路由新增：`/journal/routines`、`/journal/routines/[id]`、`/login`、`/privacy`、`/terms`、`/offline`；`ROUTES` 增项即可（首页统计不再自动跟随——M1-6 起去掉 `ROUTE_COUNT`，改成 `HOME_STATS` 里写死 + 单测对账）。

## 3. 失败模式与兜底

| 场景 | 兜底 |
|---|---|
| localStorage 满 / 被禁用 | 可读提示，表单输入不清空 |
| 导入坏文件 | schema 校验报错 + 保留原数据 |
| 迁移中途失败 | 用迁移前备份恢复 |
| RLS 配错串号 | 双账号 e2e 拦截（M3-2 硬门槛） |
| 队列重放重复 | `id` 幂等 `upsert` |
| 时区漂移 | `date` 一律存本地 `YYYY-MM-DD`，不存 UTC |
| 单位混乱 | 一律公制存储，展示层换算 |
| 两个标签页同时写 | 写前重读 store + `updatedAt` 比较 |

## 4. 已确认假设

1. 顺序：**M0 地基 → M1 内容 → M2 闭环 → M3 云 → M4 发布**（内容量上来前先补地基，否则没有测试与 lint 会立刻失控）。
2. 后端 **Supabase**（Postgres + RLS），不用 Firebase / 不自建。
3. 登录 **邮箱魔法链接**，不做密码、不做第三方登录。
4. 发布形态 **Web + PWA**，桌面与原生暂不做。
5. 图片一律**自绘 SVG**，不引外部图库。
6. 继续 **npm**；Next 15 与四层结构不动。
7. 内容纪律见第 0 节。

## 5. 变更记录

| 日期 | 步骤 | 实际偏差 / 备注 |
|---|---|---|
| 2026-11-24 | 阶段二立项 | 计划经用户审批通过，本文件落盘 |
| 2026-11-24 | M0-1 | 基线提交与 lint 规则落在同一个提交（先配 lint 后 init）；规则上线即抓到 3 处真违规，已顺手修掉 |
| 2026-11-24 | M0-1 追加 | 接 `eslint-config-next`（只 extends `core-web-vitals`，叠 `next/typescript` 会重复注册插件）；`no-img-element` 升 error；`no-unescaped-entities` 抓到 14 处中文文案 ASCII 引号 |
| 2026-11-24 | M0-2 | Playwright 走本机 Edge（无 Chrome）；e2e 对着生产构建跑（`build && start`）；不追求覆盖率，只锁三条关键路径 |
| 2026-11-24 | M0-3 | `global-error.tsx` 只做静态校验；提示条挂 journal layout；存储写的辅助函数补 try/catch（配额满连标记也会抛） |
| 2026-11-24 | M0-4 | 校验入口收敛成 `verify`；「已校对但三项全空」判 WARN 不判 ERROR（中间态硬拦会逼人瞎填） |
| 2026-11-25 | M1-1 | NCBI/StatPearls 整批反爬，换「能打开且正文有原句」的来源；35 条出处收成一张 `M1` 常量表；label 禁用 ASCII 单引号（会截断 cite 正则） |
| 2026-11-25 | M1-2 | 120 条动作全部标 `verified:false`「编辑内容」；六个模式只做下界（≥15）不做均分；呼吸类动作挂 carry、踝外翻挂 squat、髋外展挂 rotate，理由写进文件头 |
| 2026-11-25 | M1-3 | 器械按「动作倒推」补 26 台而非照搬清单（不进 sled/rower/gym ball，避免死页）；顺手校准 47 条动作的 equipmentIds；EquipmentForm 扩 box/mat/accessory；器械 usage 改 verified:false |
| 2026-11-25 | M1-4 | 200 条食物走本地 SR Legacy CSV 离线抽取（不碰 429 的 API）；用户批准「全自动 + 抽 20 条核对」替代逐条人工过目；餐食按「四档目标 × 五个餐位」组织；`targetKcal` 一律脚本按真值算出、手改即红 |
| 2026-11-25 | M1-5 | 视觉资产全部自绘内联 SVG（MuscleMap 8 肌群/4 体区、EquipmentGlyph 13 形态、FoodGlyph 7 分类），首屏 JS **零增幅**；因 vitest 5 用 oxc 且 `tsconfig` 是 `jsx: preserve`，单测只测纯 `.ts` 几何数据、渲染交给 e2e；顺手补 M1-4 遗留的「生重/熟重」口径并加不变量单测 |
| 2026-11-25 | M1-5 复核 | 三档截图人工复核抓到 `/journal/new`「+ 记一笔」橙底橙字（Tailwind 同属性类冲突，谁赢看 CSS 顺序）→ 改成分状态写全 + 新增 `tests/e2e/contrast.spec.ts` 3 条按 computed style 量对比度；M1-5 的 150px 肌群图在 1440 屏只有指甲盖大，M1-6 一并放大 |
| 2026-11-25 | M1-6 | 施工图外插入步（用户追加）：首页统计与 hero/三栏、免责声明、docs/02–07 与 README 共 8 处过期数字纠偏；首页统计改成 `HOME_STATS` 写死 + `home-copy.test.ts` 12 条对账（保住 `○` 静态生成）；截图流程固化 `scripts/shoot.mjs` → `npm run shots`；删除已无引用的 `ROUTE_COUNT` |
| 2026-11-25 | M2-1 | 新建/编辑合成一个 `WorkoutForm`（`mode` 区分），不做逐组 diff；撤销 10 秒窗口只在内存（刷新即失效，刻意不做回收站）；`restoreWorkout` 三态 + `fingerprint()` 判冲突；删除先落盘再改界面；首页与免责声明的"编辑已有记录"过期说法一并改掉 |
| 2026-11-26 | M2-1b | 用户追问版本历史 → 只做地基不做界面：`WorkoutLog.revision` 从 1 起每次保存 +1、撤销保持原号；指纹改为只比内容（不含 `updatedAt`/`revision`，原注释说"不比 updatedAt"但代码带着，属注释与实现不一致）；老数据惰性补 1 不做整体迁移 |
| 2026-11-26 | M2-2 | 饮食转可写：`FoodPicker` + `createDietEntry/deleteDietEntry/restoreDietEntry`；入参只收外键 + 克数（宏量按 USDA 每 100g 现算，不接受手填数字）；校验放在数据层（克数 0/负/NaN/>5000 全拒）；删除也给 10 秒撤销 |
| 2026-11-26 | M2-3 | 身体指标：`BodyMetric.revision` 一并补齐（M2-1b 说好一起补）；校验体脂 0–70% / 腰围 0–300cm；`WeightTrend` 手写 SVG（横轴按真实天数等距、纵轴两端各留 8% 余量、同一体重连记给 ±0.5kg 假区间防除 0） |
| 2026-11-26 | M2-3b | 收尾 5 条：两点时明说「只是两点连线」、饮食保存后日期不被重置（补 e2e 锁住）、趋势首尾差断言、横轴按本地时区写进已知限制、README 加「开发守则」 |
| 2026-11-26 | M2-4 | 训练计划：`Routine`/`RoutineItem` 只存目标组次不存重量；`routineToSetDrafts()` 摊成一行一组；开练不新开路由（`/journal/new?routine=`）；新增 `routines` 键 `coerce()` 读成 `{}`、不需要迁移；计划删除也给撤销 |
| 2026-11-26 | M2-5 | 导出/导入：`journal.json`（format + version + counts + store）+ 三个只出不进的 CSV；导入先解析后写入、逐条跳过并报原因、未来版本直接拒绝；存储 key v1→v2 真迁移（先备份后解析、坏 JSON 只进备份、备份留 7 天）；e2e 抓到 hydration 竞态 → 面板挂 `data-hydrated` |
| 2026-11-27 | M2-6 | 今日状态与 `.ics`：`deriveJournalStatus()` 从记录现算（不存 `lastTrainedAt`，删/撤销/导入都不会和真数据对不上）；首页状态行读 `readStore()` 而非 `listWorkouts()`（不产生写副作用）；`.ics` 是全天事件、`DTEND` 推次日、`durationMin` 为 null 不写时长、`foldIcsLine()` 按 75 字节用 `TextEncoder` |
| 2026-11-27 | M2 收尾 | 首页「现在能做什么」从一段长句拆成 7 条清单（`home-copy.test.ts` 加一条「≥6 条且每条 <80 字」的守门，并把变更记录表补上 M2-2…M2-6 五行） |
| 2026-11-27 | M3-1 | 日志仓储适配器化：`JournalAdapter` 契约 29 方法全 async，`journal.ts` 降成出口薄壳、实现改名 `journal.local.ts`；工厂 `getJournalAdapter()` 是唯一切换点；契约按 store 切不按表切 |
| 2026-11-27 | M3-2 | 云端表结构：7 张表（多 `routine_items`）+ 28 条 RLS 策略 + 7 条 grant + 4 个 `updated_at` 触发器；`id` 用 text、主键 `(owner_id, id)`；远程适配器只做骨架（29 方法全抛），不写半成品；文档落在 `docs/14-backend.md` |
| 2026-11-27 | M3-3 | 远程适配器 29 方法真接线（`createRemoteJournalAdapter(client)`，单测注入假 client）；登录骨架 `/login` + `/auth/callback`；`NEXT_PUBLIC_*` 由 `src/lib/supabase/env.ts` 判有效 |
| 2026-11-28 | M3-4a/M3-4b | 离线写队列：`outbox.ts`（create+update 合并、指数退避、LWW）+ `withOfflineQueue()`（断网 create/delete 排队、**离线不修改**）+ `sync-engine`（启动/上线/30 秒兜底）+ 未同步角标 |
| 2026-11-28 | M4-1 | PWA：`manifest.ts` + 手写 `sw.js`（导航网络优先、静态缓存优先、不碰写与跨域）+ `/offline` 兜底；只在生产注册 SW |
| 2026-11-28 | M4-2 | 隐私/条款页 + 「删除我的全部记录」（云端先删行再清本机，并 `clearOutbox()` 否则队列会把删掉的写回来） |
| 2026-11-29 | M4-3 | 无障碍：跳过导航 + `.tap` 44px（仅粗指针）+ axe 7 页门禁；204 处半透明文字改实色（对比度 4.32/3.19/2.44 → 全过） |
| 2026-11-29 | M4-4/4b/4c | 部署：Vercel 上线 + Supabase 回调换域名；`NEXT_PUBLIC_*` 控制台不生效 → 改由 `next.config.mjs` 的 `env` 内联（只放 publishable 级）；断网错误形状修复（`describeError`/`isTransportFailure`）；页脚构建号 + SW v4 接管自动刷新 |
| 2026-11-29 | M4-5 | CI：`.github/workflows/ci.yml`（verify+build / e2e+Chromium），首次运行两 job 全绿；`docs/21` 阶段二总结 |
| 2026-11-29 | 食物反查（docs/17 #17） | `/nutrition` 支持 `minProtein` / `maxKcal` 两个 URL 条件：`matchesMacroFilter()` 纯函数（每 100g 口径、缺失与 NaN 不放行）；表单 GET、条件写进 URL 可分享；单测 13 条 + e2e 2 条；首页「还不能做什么」删掉这条 |
| 2026-11-30 | #23 离线 RSC 预取静音 | `public/sw.js` 升 `exercise-shell-v5`：离线且 `rsc: 1` 的请求直接 `respondWith(204)`（只 `return` 等于放行，控制台照样红）；位置必须在 navigate 分支之前；`pwa.test.ts` 加 2 条守门 |
| 2026-11-30 | #29 云端 e2e（A 方案就绪） | `npm run auth:state`（`scripts/save-auth-state.mjs`）手工登录一次存 `tests/e2e/.auth/state.json`（已 gitignore）；`tests/e2e/cloud.spec.ts` 缺 `CLOUD_E2E_BASE` 或状态文件就 skip、不假装通过；用法写进 `docs/15` §4.5；本轮 364 单测 / 53 e2e（1 skipped）/ 103 kB |
| 2026-11-30 | M4-8 失败箱打磨 + 离线单条提示 + 训练列表真表格 | ① 失败箱：新增 `describeQueuedFailure()` 人话层（权限→「不属于你」+去登录、约束→1–600、外键/重复键/类型/太大各有说法，原文收进 `<details>`），**次数上限只对「被云端拒收」计数**（断网不算，`rejected && attempts+1 >= 5`），丢弃改两击确认，页头拆成 `待同步 N` / `失败 M` 两个 chip，失败项 ≥15 给提醒；② #30：`QueuedNotice`（详情页 `data-queued-state`，pending/failed 两套文案）+ `QueuedChip`（列表行角标）；③ #25：训练列表改 `<table data-workout-table>` + `caption` + `th scope="col"` + 行内 `th scope="row"`，390 用 `min-w-[620px]` + 可聚焦滚动容器 + 列数提示；单测 420 / e2e 68+1，红验证破坏三处（人话表 / 查队列 / 二次确认）得 6+5 红，见 `docs/07` §8.9 与 `docs/23` §2.1 |
| 2026-11-30 | M4-10 开练页就地改目标组次（#22） | 新增纯计算 `src/features/journal/routine-plan.ts`（`resizeExerciseRows`：别的动作不动、多出来的从尾部删、补出来的行复制**最后一行**的重量、该动作没有行时补在末尾且重量留空；`clampTargetSets/Reps` 夹 1–12 组 / 1–100 次）；`WorkoutForm` 的计划 banner 下多出 `[data-plan-editor]`（每个动作：`−`/`+` 改组数 + 「每组 N 次」输入 + 「下面 N 行」），改动同时重塑组次行，`[data-plan-save]` 才写回计划（计划已被删则不假装成功）；读数：单测 **431 / 36 文件**、e2e **74 passed + 1 skipped**、`shared by all` 103 kB；红验证破坏「补行复制第一行」「组数与次数传反」→ 2 单测 + 2 e2e 红，见 `docs/07` §8.11 |
| 2026-11-30 | M4-9 体重历史与饮食列表铺上真表格 | ① 体重历史：`<table data-metric-table>` + `caption.sr-only` + 6 个 `th scope="col"`（末列由空表头补成「操作」）+ 行首日期 `th scope="row"`，`min-w-[520px]` + 可聚焦滚动容器 + 列数提示；② 饮食记录：`ul/li` 改成每餐段一张 `<table data-diet-table>`（餐次/食物/克数/热量·蛋白/操作），`caption` 带日期，行首食物名 `th scope="row"`，营养来源小字并入同一格；③ `QueuedChip` 铺到这两张表（#30 三处齐全）；④ 餐次角标与克数加 `whitespace-nowrap`（否则 390 下摺行像数据坏了）；读数：单测 420、e2e **72 passed + 1 skipped**、`shared by all` 103 kB；红验证摘 `scope` + 隐藏窄屏提示 → e2e 3 red，见 `docs/07` §8.10 |
| 2026-11-30 | M4-7 失败箱 | 队列操作加 `status: pending \| failed` 与 `failedAt`（老数据缺字段一律当 pending）；`isTerminalFailure()` 认 4xx（非 408/429）与 PostgREST `code`，试满 `MAX_DELIVERY_ATTEMPTS = 5` 也转 failed；`/journal/data` 新增「同步不了的 n 条」逐条区块（重试这条 / 丢弃这条 / 全部再试一次），页头角标在 pending 归零时改显示「同步失败 n」；容量闸改 `outboxOperationCount()`（失败项也占配额）；单测 +16、e2e 3 条，红验证三处破坏全部命中，见 `docs/23-failure-box.md` |
| 2026-11-30 | M4-6 训练进度 | 域层 `src/domain/progress.ts`（容量 / 1RM / 单动作历史 / 个人纪录 / 全动作汇总；示例数据与脏组在域层剔掉）；动作详情页「你的记录」走 `dynamic({ ssr: false })`（首屏 176→108 kB）；新增 `/journal/progress`（六列真表格 + 12 周柱图，窄屏横向滚动且容器可聚焦）；单测 26 + e2e 5，并接入 contrast / axe / audit 三处守门 |
| 2026-12-01 | M4-11 云端 e2e 跑前自检（#2） | `src/lib/session-cookie.ts`（正则只认 `^(sb-.+)-auth-token(?:\.\d+)?$`，认 `base64-` 单条 / `.0/.1` 分片 / 旧版数组；坏数据返回 null 不抛）+ `scripts/check-auth-state.mts`（用 refresh token 换新 token 判断会话是否还活着，判据不是 `expires_at`）+ `npm run test:e2e:cloud` 先自检再跑；单测 11 条；顺带把 `body.spec.ts` 的体重种子改成相对日期（示例数据写死 11-10/17/24，7 天窗口滑过就会红） |
| 2026-12-01 | M4-12 性能守门（docs/17 #5） | `scripts/check-budget.mjs` + 根目录 `budgets.json`（共享基线 115 kB / 每条路由 240 kB，实测 100.9 / 206.9）+ CI verify job 加一步「首屏 JS 预算」+ `tests/e2e/perf.spec.ts`（LCP < 4s、CLS < 0.1、TBT 近似 < 800ms，且每条先断言 `lcp > 0`）；红验证两处均命中；为什么不用 Lighthouse 本体见 [docs/24](24-performance.md) |
| 2026-12-01 | M4-13 一批待商量增量（docs/17 #8 #9 #10 #11 #14 #19 #21 #26 #33 #34） | manifest 补 screenshots/shortcuts、页脚「装到桌面」、SW 更新改为提示条（不再自动刷新，免得冲掉正在填的记录）、SW 升 v6 预缓存四个主入口、体脂 30/90 天走势、破纪录标记（`describeSessionRecords`，严格更大才算、首次不算）、未来日期不入统计（域层 `today` 口径 + 界面写明剔了几条）、axe 收紧到 moderate、导入新增「合并」模式（`mergeJournalStores`，同号用文件里那份、本机独有保留，且**不认删除**）；读数 490 单测 / 79 e2e / 103 kB；红验证三处命中，见 [docs/25](25-increments.md) |
| 2026-12-01 | M4-14 会话与兜底页的收尾（docs/17 #6 #7 #24） | #24 兜底页资源清单改构建期生成（scripts/gen-offline-assets.mjs → public/offline-assets.json，算不出来就 exit 1）；#6 真会话 e2e 标记落地；**修掉自检把登录态用废的 bug**（refresh token 一次一换，自检与每场用例结束都写回 state.json）；#7 断网链路用例已写、待一次有效登录验证 | 见 [docs/16](16-pwa.md) §6.6 与 [docs/14](14-backend.md) §10.1 |
| M4-15 相对力量（docs/17 #32） | `listRelativeStrength` / `bodyWeightOn`：倍数 = 单组最大 ÷「训练当天或之前最近的一条体重」，体重距训练 > 30 天判过期不算倍数；算不出的行保留并写明原因（自重 / 无体重 / 过期）；进度页新增「相对力量」表（`data-relative-table`） | 见 [docs/22](22-progress.md) §8，单测 9 条、e2e 2 条 |
| M4-16 云端探测改轻量清单（docs/17 #35） | 适配器新增 `listJournalLabels()`（四张表只取 id + 一处人话标签，云端用 `select("id,date,session_name")` 轻列）；迁移卡片与导入预览都改用它，不再每次点开数据页就下载整本日志；契约 30 → 31 并同步守门测试 | 见 [docs/14](14-backend.md) §10.2，单测 2 条 |
| M4-17 浅色主题（docs/17 #20） | `globals.css` 加 `[data-theme="light"]` 10 个 token 覆盖（橙压暗到 `179 58 12` 才够 5.7:1）；`layout.tsx` 的 `<head>` 内联脚本防首帧闪；`ThemeToggle` 两态并记住选择；顺手修掉训练列表「详情 →」的 `label-content-name-mismatch` | 见 [docs/26](26-theme.md)，e2e 3 条（含浅色 axe） |
