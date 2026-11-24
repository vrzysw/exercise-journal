# 08 · 联调验收与扩展指引

> 步骤 7 的产出。记录**这一版到底能做什么、怎么验、以及想改时从哪儿下手**。
> 验收时间：2026-11-24。所有数字都是当场跑出来的，不是估算。

---

## 1. 验收矩阵

| 检查项 | 判定标准 | 结果 | 证据 |
|---|---|---|---|
| 类型 | `npx tsc --noEmit` | ✅ exit 0 | 全项目 strict |
| 数据完整性 | `npm run check:data` | ✅ 无悬空引用、无重复 id/slug、无孤儿、fitFor 自洽、**14/14 食物可追溯到 FDC** | 见第 3 节 |
| 死链与控制台 | `npm run audit:links` | ✅ 89 条内部链接、死链 0、控制台错误 0 | 生产模式跑过 |
| 响应式 | `npm run audit:layout` | ✅ 16 路由 × 3 视口（390/768/1440）无横向溢出 | 生产模式跑过 |
| 生产构建 | `npm run build` | ✅ 编译 2.0s，90 个静态页预生成 | 见第 4 节 |
| 生产运行 | `npm start` 后逐路由探活 | ✅ 11 条探针：10×200 + 1×404（`/nope-404`） | |
| 写路径 | 真点按钮：新建训练 → 列表 → 详情 → 两步删除 | ✅ 全部通过，`pageerror` 0 | 步骤 6 |
| 交叉跳转 | 12 条"页面必须有指向 X 的链接"断言 | ✅ 全部命中 | 见第 5 节 |

## 2. 命令清单

```bash
npm run dev           # 开发（3000）
npm run build         # 生产构建（先停 dev，否则抢 .next）
npm start             # 生产运行
npm run typecheck     # tsc --noEmit
npm run check:data    # 数据体检（含 USDA 出处断言）
npm run audit:links   # 爬全站查死链 + 控制台报错
npm run audit:layout  # 三视口查横向溢出并出图到 .shots/
```

两个 audit 脚本支持 `BASE_URL` 环境变量，可以对生产服务器跑：

```bash
$env:PORT=3100; npm start
$env:BASE_URL="http://localhost:3100"; node scripts/audit-links.mjs
```

## 3. 数字总账

| 实体 | 数量 | 备注 |
|---|---|---|
| 肌肉 `Muscle` | 25 | **25/25 解剖已校对**（StatPearls 20 + Gray's 42 版 5） |
| 器械 `Equipment` | 14 | 6 台「通用载荷」不写目标肌群 |
| 动作 `Exercise` | 32 | 复合 16 / 孤立 16，6 种模式全覆盖 |
| 食物 `Food` | 14 | 全部 USDA FDC 可追溯，增肌 5 / 减脂 9 / 中性 3 |
| 餐食 `MealTemplate` | 4 | `targetKcal` 与实算一致（漂移探测器） |
| 路由 | 17 | 首页 + 4 个概览 + 6 个详情 + 4 个日志子页 + 免责 + 404 |

## 4. 生产构建形态

```
○ 静态        / /disclaimer /journal /journal/{body,diet,new,workout} /icon.svg
● SSG         /muscles/[slug]×25  /equipment/[slug]×14  /exercises/[slug]×32  /nutrition/meals/[slug]×4
ƒ 按需渲染    /muscles /equipment /exercises /nutrition /journal/workout/[id]
```

`●` 与 `○` 意味着**内容页不依赖运行时**，接 Supabase 后只有 `ƒ` 这批需要换数据来源。
`ƒ` 里前四个带 `searchParams`（筛选轴走 URL），`/journal/workout/[id]` 是因为 id 来自
localStorage、构建期不可知。

首屏 JS 103 kB（共享），日志页 136 kB（多出的 33 kB 是 localStorage 那套 UI 逻辑）。

## 5. 交叉跳转矩阵（步骤 7 新加）

| 从 | 必须能到 |
|---|---|
| `/` | 四个模块入口 |
| `/muscles/pectoralis-major` | `/exercises/bench-press`、`/equipment/adjustable-bench` |
| `/exercises/bench-press` | `/muscles/pectoralis-major`、`/equipment/barbell` |
| `/equipment/parallel-bars` | `/exercises/dip`、`/equipment/adjustable-bench` |
| `/nutrition` | `/nutrition/meals/high-protein-lunch` |
| `/journal/diet` | `/nutrition` |
| `/journal/workout/demo-workout-1` | `/exercises/back-squat` |

**这一轮走查抓到并修掉一个真问题**：肌肉详情页的「关联器械」原先只查
`equipment.targetMuscleIds`（一级反查），而通用载荷按规矩不写目标肌群 —— 结果胸大肌的
器械栏只剩龙门架和双杠，看起来像"练胸不需要器械"。

修法不是往数据里塞假 target，而是**加一条二级反查**（肌肉 → 动作 → 器械）并合并渲染：

```ts
listEquipmentUsageForMuscle(muscleId)  // src/data/repositories/muscles.ts
```

合并而非并列，是因为龙门架同时满足两条路径，并列会重复显示。
现在胸大肌显示 6 台：可调训练凳(2) / 哑铃(2) / 杠铃 / 龙门架「直接目标」/ 深蹲架 / 双杠「直接目标」。

## 6. 这一版守住的硬约束（自检）

| 约束 | 出处 | 现状 | 怎么防止以后被破 |
|---|---|---|---|
| 营养数据必须官方可追溯 | 用户 m01144 | 14/14 来自 USDA FDC | `check:data` 的 `usda()` 断言（**曾故意插一条假数据验证它会红**） |
| 解剖字段不许凭记忆填 | 同上 | 25/25 有出处，其余显式 `null` | 待校对机制 + `anatomy.verified` |
| 训练/营养内容标「非医疗建议」 | 用户初始需求 | 页脚常驻 + 各详情页内嵌 | — |
| 页面不得直接 import mock | 项目自定 | `src/app`、`src/features` 全无 mock import | 人工 grep（**没有 eslint 规则兜底，属已知缺口**） |
| 领域层不得依赖 React | 项目自定 | `src/domain/*.ts` 无 react/next import | 同上 |
| 数据模型与展示分离 | 用户初始需求 | `domain` / `repositories` / `features` 三层，页面只拼装 | 目录约定 |

## 7. 要改的话从哪改

按"我想改什么"索引，不按文件树索引。

| 想改的东西 | 动哪里 | 不要动哪里 |
|---|---|---|
| 配色、圆角、字号节奏 | `src/app/globals.css` 的 CSS 变量 + `tailwind.config.ts` | 任何组件（组件里不该出现色值） |
| 加一块肌肉 | `src/data/mock/muscles.ts` 追加一条，**先 `null` + `verified:false`** | 页面（`/muscles` 自动多一张卡） |
| 加一台器械 | `src/data/mock/equipment.ts`；通用载荷 `targetMuscleIds: []` | 筛选轴（6 种阻力类型已固定，加新类型要改枚举） |
| 加一个动作 | `src/data/mock/exercises.ts`，挂上 `primaryMuscleIds` 与 `equipmentIds` | 肌肉/器械页（反向自动出现） |
| 换营养数据源（如中国食物成分表） | 只替换 `src/data/mock/foods.ts` | 页面、仓储、`MacroRow` |
| 加一个筛选轴 | 页面 `searchParams` 校验 + 一个 `FilterRow`，仓储加一个 `listXByY()` | `domain`（除非新轴是新字段） |
| 接真实后端 | `src/data/repositories/*`（签名已是 async 且返回 readonly）+ `journal-storage.ts` | 所有 `src/app` 与 `src/features` |
| 加登录 / 用户体系 | 新建 `src/data/auth/`，把 journal 的 `ownerId` 加进 store | 知识库那部分（public-read，不需要用户） |
| 加图表 | 新 `features/journal/Charts.tsx`，读同一批 repository | `domain`（指标已归一化，够画图） |
| 加一个模块（第 5 个方向） | `routes.ts` 加 4 条 + `features/<新模块>/` + `app/<新模块>/` + `mock` 一组 | 现有四模块（除非要交叉引用） |
| 改免责声明文本 | `src/app/disclaimer/page.tsx` + `SiteFooter` | — |

## 8. 已知限制（汇总，都不是 bug）

| 限制 | 为什么现在这样 | 处理时机 |
|---|---|---|
| 训练记录不能编辑 | 编辑要表单回填 + 部分更新语义 + 并发覆盖，是独立一步 | 用户明确要求时 |
| 饮食日志只读 | 真正能用的饮食日志需要食物检索 + 份量记忆 + 一餐多条目 + 日汇总对目标 | 做营养目标时 |
| 无图表 | 本阶段明确不做复杂统计图，趋势用一行文字（`比上次 -0.2 kg`） | 有 30 天以上真实数据后 |
| 无人体示意图 / 器械图 | 分区一改图要重画，是沉没成本 | 若做，用抽象分区框图 |
| 日志存 localStorage | 无后端 | 接 Supabase 时只改两处 |
| 无 eslint 强制分层 | 靠人工 grep + 目录约定 | 用 `eslint-plugin-boundaries` 或 `import/no-restricted-paths` |
| `next dev` 首访水合慢 | dev 冷编译，生产无此现象 | 不是问题 |
| 移动端底部 tab 与表单可能重叠 | fullPage 截图里 fixed 元素会压在内容上，实际滚动不受影响 | 不是问题（已用视口截图验证） |

## 9. 下一步建议（按性价比排序）

1. **补 eslint 分层规则** —— 现在"页面不得 import mock"只写在文档里，20 行配置就能变成 CI 拦得住的东西。
2. **训练记录编辑 + 动作维度历史** —— "上次卧推多少"比"总容量多少吨"有用得多，这是日志模块真正的价值点。
3. **饮食日志可写（先只做"从餐食模板一键记一餐"）** —— 不做食物搜索，成本可控，却能立刻验证"日志 ↔ 营养库"这条链路。
4. 补肱桡肌、胫骨前肌、内收长肌、髂腰肌（NBK 号已定位，只差抄字段）。
5. 训练计划编排（`Exercise.pattern/plane` 就是为此留的，但现在做等于跳过上面 1–3）。
