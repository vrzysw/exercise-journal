# 00 · 第0步：方案确认（定稿 v0.2）

> 状态：**定稿待开闸**。合并 A 版（Bold · 板块更明确）提出的 4 项质疑后收敛。
> 本文件是后续 7 步的契约基线：改结构先改这里，再改代码。不含代码实现。

**v0.2 变更**（相对 v0.1）：
1. 新增 `Exercise`（训练动作）瘦核心 —— A 版指出的硬伤，肌肉与器械之间缺铰链。
2. `Food` 单一 owner 明确为 `nutrition`，日志只存 `foodId + grams` 引用。
3. 日志第 6 步范围定为 **②**：训练 + 体重可写，饮食日志只读。
4. 解剖数据收敛为 **5 条已校对 + 其余显式 null「待校对」**。
5. 路由按模块细分（A 版更强的一点），上限 15 条。

---

## 0. 前提

1. **粗糙原型**，不是可交付产品。目标是「结构对、能跑、能看」。
2. **一定大改**：IA、数据模型、页面、技术选型都可能推翻。验收标准是**「改起来要动几个文件」**。
3. 本阶段只到：入口 → 概览 → 分类/字段 → 示例卡片 → 详情占位。
4. 不做：登录支付、AI 计划、复杂统计图、真实营养库、真实后端。
5. 训练/营养内容标「非医疗建议」，全站免责声明。

---

## 1. 核心架构：两个域 + 三层

| 域 | 内容 | 特征 | 存储 |
|---|---|---|---|
| `library` 知识库 | 肌肉 / 器械 / 动作 / 食物 / 餐食 | 公共只读、可整体替换、未来可变 CMS | 静态 mock |
| `journal` 记录 | 训练日志 / 饮食日志 / 身体指标 | 私有可写、按日期增长、未来要 user_id | localStorage |

四入口在**导航上平级**（你要的四个方向），在**数据层分域**。理由：`胸大肌`（public read）与`我今天的卧推`（owner only）权限模型不同，混一个 store，接 Supabase 那天必裂。

| 层 | 位置 | 铁律 |
|---|---|---|
| 契约 | `src/domain/` | 纯类型 + 枚举 + 纯函数 selector，**禁 import React** |
| 数据 | `src/data/` | 页面**只准**经 `repositories` 取数，禁直接 import mock |
| 视图 | `src/features/<模块>/` | 自带 components/hooks，`index.ts` 唯一出口；`app/` 只做路由壳 |

---

## 2. 路由（15 条，上限，不再加）

| # | 路由 | 类型 |
|---|---|---|
| 1 | `/` | 概览：四入口大卡 + 今日占位 + 免责条 |
| 2 | `/muscles` | 概览：部位筛选 + 肌群分组 |
| 3 | `/muscles/[slug]` | 详情占位：解剖卡 + 功能 + 关联动作/器械 |
| 4 | `/equipment` | 概览：阻力类型 / 目标肌群 双轴 |
| 5 | `/equipment/[slug]` | 详情占位：使用步骤 + 安全警示 + 目标肌群 |
| 6 | `/nutrition` | 概览：营养目标静态位 + 餐次时间轴 |
| 7 | `/nutrition/foods/[slug]` | 详情占位：宏量分解 + 适用场景 |
| 8 | `/nutrition/meals/[slug]` | 详情占位：组合明细 + 合计宏量（派生） |
| 9 | `/journal` | 概览：日期列表 + 三类入口 |
| 10 | `/journal/workout` | 训练日志列表 |
| 11 | `/journal/diet` | 饮食日志列表（只读） |
| 12 | `/journal/body` | 身体指标列表 |
| 13 | `/journal/new` | 占位表单：训练 / 体重 二选一 |
| 14 | `/journal/workout/[id]` | 详情占位：组数明细 |
| 15 | `/disclaimer` | 免责声明 + 数据来源 + 版本 |

+ `not-found`。路由字符串统一 `src/lib/routes.ts`，页面禁硬写。

---

## 3. 五大实体（原四模块 + Exercise 铰链）

### 3.0 `Exercise` 训练动作 —— 新增，瘦核心

肌肉页要「关联训练动作」、器械页要「用这台器械做什么」，缺这个实体就只能写死字符串。

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `slug` / `nameZh` / `nameEn` | string | |
| `pattern` | `push \| pull \| squat \| hinge \| carry \| rotate` | 动作模式，**分类主轴** |
| `primaryMuscleIds` / `secondaryMuscleIds` | string[] | 关系拥有方 |
| `equipmentIds` | string[] | 可用器械（可空 = 自重） |
| `isCompound` | boolean | 复合/孤立 |

规模：12–20 条。页面：**本阶段不单独开页**，只作为肌肉/器械详情里的关联卡片（避免第 4 个入口之外再长一个）。

### 3.1 人体肌肉 —— `region → muscleGroup → muscle`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` / `slug` | string | |
| `nameZh` / `nameEn` / `latinName` | string | 拉丁名可 null |
| `regionId` / `groupId` | string | 三层归属 |
| `layer` | `'superficial' \| 'deep'` | |
| `origin` / `insertion` / `innervation` | `string[] \| null` | **null = 待校对**，不编造 |
| `jointActions` | `JointAction[]` | 屈/伸/内收/外展/内旋/外旋 |
| `functions` | string[] | 自然语言 |
| `sourceRef` | `string \| null` | 校对来源，null 则整块标注「待校对」 |
| `relatedEquipmentIds` | string[] | **派生，不落库** |

**内容承诺**：5 条已校对（胸大肌 / 背阔肌 / 股四头肌 / 臀大肌 / 腹直肌），其余 7–9 条只有名称与归属，解剖字段 `null` 并显示「待校对」。不编 40 块肌肉的止点。

### 3.2 健身器械 —— `resistanceType × targetMuscleIds`

`resistanceType`：`free_weight / machine / bodyweight / band / cardio`

| 字段 | 类型 | 说明 |
|---|---|---|
| `targetMuscleIds` / `secondaryMuscleIds` | string[] | **关系拥有方** |
| `setupSteps` / `executionCues` | string[] | 调节步骤 / 动作要点 |
| `safetyNotes` | string[] | 详情页警示块 |
| `difficulty` | 1–5 | |
| `alternatives` / `homeFriendly` | string[] / boolean | 无器械替代 / 家用友好 |

### 3.3 健身用餐 —— `mealSlot → foodItem → mealTemplate`

`Food` **唯一 owner = nutrition**。日志只存引用，绝不复制食物数据。

| 字段 | 类型 | 说明 |
|---|---|---|
| `food.macros` | `{ kcal, proteinG, carbG, fatG, fiberG }` | 每 `servingGrams` 克 |
| `food.category` | `protein \| carb \| fat \| veg \| fruit \| dairy \| supplement` | 筛选轴 |
| `food.allergenTags` / `giLevel` | string[] / `low\|mid\|high\|null` | |
| `meal.itemRefs` | `{ foodId, grams }[]` | 组合明细 |
| `meal.totals` | 派生 | **不落库** |

「每日营养目标」属用户档案 → 本阶段只在 `/nutrition` 顶部做静态展示位，不落数据。

### 3.4 健身日志 —— 三实体共用壳

| 实体 | 关键字段 | 可写 |
|---|---|---|
| `workoutLog` | `date, title, durationMin, blocks[{ exerciseId \| exerciseName, sets[{reps, weightKg, rpe?, restSec}], notes }]` | ✅ |
| `dietLog` | `date, slot, items[{ foodId, grams }], macros(派生)` | ❌ 只读 |
| `bodyMetric` | `date, weightKg, bodyFatPct?, waistCm?, sleepHours?` | ✅ |

存储 `localStorage`，key 前缀 `fit.v1.*`，一层 `JournalRepository` 适配；接 Supabase 只换实现。**零图表**：概览只做日期列表 + 派生小计文本（「4 动作 / 12 组 / 3,480 kg」）。

---

## 4. 数据归属（唯一事实来源表）

| 关系 | 拥有方 | 反向 |
|---|---|---|
| 器械 ↔ 肌肉 | `equipment.targetMuscleIds` | `selectors.equipmentByMuscle()` |
| 动作 ↔ 肌肉 | `exercise.primaryMuscleIds` | `selectors.exercisesByMuscle()` |
| 动作 ↔ 器械 | `exercise.equipmentIds` | `selectors.exercisesByEquipment()` |
| 日志 → 食物 | 日志只存 `foodId` | `repositories.foodById()` |

单向拥有、反向派生，禁止双写。

---

## 5. 目录结构

```
src/
  app/                      路由壳（只组装，不写业务）
    layout.tsx  page.tsx
    muscles/  equipment/  nutrition/  journal/  disclaimer/
  domain/                   纯类型 + 枚举 + selector（禁 React）
    common.ts               Id, Meta, JointAction, ActionPattern, Disclaimer
    library/                muscle.ts  exercise.ts  equipment.ts  food.ts  meal.ts
    journal/                workout.ts  diet.ts  bodyMetric.ts
  data/
    mock/                   muscles.ts  exercises.ts  equipment.ts  foods.ts  meals.ts  logs.ts
    repositories/           index.ts（页面唯一取数入口）
    storage/                local.ts（journal 适配）
  features/{muscles,equipment,nutrition,journal}/
  components/ui/            Card Badge Chip SectionHeader StatRow EmptyState DisclaimerNote
  lib/                      routes.ts  cn.ts
  styles/                   tokens.css  globals.css
```

**「便于大改」的自检**：换视觉 → 只改 `tokens.css`；换数据源 → 只改 `repositories`；换信息架构 → 只改 `domain/`；加模块 → 新建一个 `features/` 目录。

---

## 6. 视觉：① 运动科学工具感（= A 版选项①，与 Bold 同向）

| Token | 值 | 说明 |
|---|---|---|
| `--bg` | `#0B0B0C` | 近黑 |
| `--surface` / `--line` | `#151517` / `#2A2A2E` | 卡片 / 1px 硬边 |
| `--text` / `--muted` | `#F2F2F3` / `#9A9AA2` | |
| `--accent` | `#FF5A1F` | 单一强调色 |
| 标题 | `clamp(40px,7vw,88px)`，行高 .95，字距 -.03em | 数据工具感靠字重与密度，不靠装饰 |
| 圆角 | 2px | 硬边即签名 |
| 动效 | 150ms ease-out，仅 hover/入场 | |

响应式：单一断点 768px；移动端卡片单列、导航收为底部四宫格。

---

## 7. 决策分级

| 级别 | 内容 | 结论 |
|---|---|---|
| 🧱 硬 | 响应式 Web；Next.js 15.x + TS + Tailwind + npm | 按你原文约束（见对话中我对 A 版「改 Vite」意见的处理） |
| 🧱 硬 | library / journal 分域；单向拥有关系；日志 localStorage | 定 |
| 🧱 硬 | 引入 `Exercise` 瘦核心；`Food` owner = nutrition | 定（A 版贡献） |
| 🧩 软 | 路由命名；卡片布局；示例条数 8–12 | 随时可改 |
| 🌱 钩子 | 用户档案/营养目标；收藏；i18n；图表；动作库独立页 | 只留位 |

---

## 8. 步骤计划

| 步 | 内容 | 验收 |
|---|---|---|
| 1 | 脚手架 + 全局布局（四入口、token、空页、免责、响应式） | `npm run dev` 起得来，四入口进得去 |
| 2 | 领域模型 + mock（含 `Exercise` 12–20 条） | 类型清晰，mock 可被页面取到 |
| 3 | 人体肌肉（分类、卡片、详情占位、待校对标注） | 分类可浏览，null 显示为「待校对」 |
| 4 | 健身器械（双轴、卡片、安全占位） | 双轴可切，安全块在 |
| 5 | 健身用餐（餐次、食物卡、宏量） | 宏量字段清晰，合计派生正确 |
| 6 | 健身日志（列表 + 训练/体重可写、饮食只读） | 写进去刷新还在 |
| 7 | 联调验收 + README + 扩展建议 | 清单全过 |

**环境实测**：Node `26.13.1` / npm `11.20.0` / git `2.55.0`；pnpm 未安装 → npm。Node 26 偏新，Next 钉 15.x 稳定线，不用 16 实验特性。

---

## 9. 风险登记

| 风险 | 影响 | 缓解 |
|---|---|---|
| 解剖数据写错 | 专业性反噬，比不写更糟 | 只 5 条已校对，其余 null + 「待校对」 |
| 日志「能写」引入 storage 层 | 多一层代码 | 已限定只训练+体重可写 |
| Node 26 + Next 版本告警 | 初装噪音 | 钉版本；不行降 Node |
| 15 条路由在步骤 1 全是空壳 | 看起来「什么都没做」 | 空壳带骨架与文案，不是白屏 |
