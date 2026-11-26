# 02 · 数据模型与 mock 数据（v0.1）

> 本文是**字段字典**，不是教程。改了模型先改这里，再改代码。

## 1. 两个数据域（最重要的一条）

| 域 | 内容 | 权限模型 | 存储 | 可写 |
|---|---|---|---|---|
| `library` 知识库 | 肌肉 / 器械 / 动作 / 食物 / 餐食 | public-read（谁看都一样） | `src/data/mock/*` | 否 |
| `journal` 日志 | 训练 / 饮食 / 身体指标 | owner-only（只属于本人） | localStorage（第 6 步） | 是 |

**为什么必须分开**：两者的权限模型不一样。混成一个 store，接 Supabase 的那天就会发现
RLS 策略写不出来——要么知识库被迫要求登录，要么日志对所有人可见。这两种都不可接受。

## 2. 目录与职责

```
src/domain/          纯类型 + 枚举 + 标签常量（禁止 import React / Next）
  common.ts          Id / Slug / IsoDate / Provenance / Difficulty
  muscle.ts          Region / MuscleGroupId / MuscleLayer / JointAction / Muscle
  equipment.ts       ResistanceType / EquipmentForm / Equipment
  exercise.ts        MovementPattern / MovementPlane / Exercise
  nutrition.ts       MealSlot / FoodCategory / MacroPer100g / Food / MealTemplate
  journal.ts         WorkoutLog / DietLogEntry / BodyMetric / JournalStore
  index.ts           唯一出口（页面只从 "@/domain" 导入）

src/data/mock/       静态数据，satisfies 对应数组类型防漂移
src/data/repositories/  页面唯一取数入口（异步签名）
```

## 3. 核心实体字段

### 3.1 Muscle（肌肉）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `Id` | 主键，`m-<slug>` |
| `slug` | `Slug` | URL 片段，改名不改它 |
| `nameZh` / `nameEn` / `latinName` | `string` / `string` / `string \| null` | 拉丁名不确定就 null |
| `region` | `"head-neck" \| "upper-limb" \| "trunk" \| "lower-limb"` | 解剖分区 |
| `group` | `MuscleGroupId` | 训练语境的检索单位（chest/back/shoulder/arm/abdomen/glute/thigh/calf） |
| `layer` | `"superficial" \| "deep"` | 浅/深层 |
| `origin` / `insertion` / `innervation` | `string \| null` | **未校对准 null** |
| `functions` | `string[]` | 人话功能描述 |
| `jointActions` | `JointAction[]` | 结构化关节动作，供筛选与关联 |
| `anatomy` | `Provenance` | `{ verified, sourceRef?, note? }` |
| `imageRef` | `string \| null` | 示意图，一期为空 |

**注意**：Muscle 里**没有** `relatedExerciseIds` / `relatedEquipmentIds`。
关系由动作与器械单向拥有，肌肉侧用 repository 反查 `listExercisesForMuscle()`。
理由：双向存 id 意味着任何一次编辑都要写两处，漏一处就永久不一致。

器械那一侧有**两条反查路径**，页面上合并成一个列表：

```ts
listEquipmentForMuscle(id)        // 一级：equipment.targetMuscleIds（谁直接以它为目标）
listEquipmentUsageForMuscle(id)   // 二级：肌肉 → 动作 → exercise.equipmentIds
```

只留一级的话，通用载荷（杠铃/哑铃）永远不出现，胸大肌页面上就只剩龙门架——
读者会以为"练胸不用器械"。二级反查不新增任何字段，只是一次派生查询。

### 3.2 Equipment（器械）

| 字段 | 类型 | 说明 |
|---|---|---|
| `resistanceType` | 6 值枚举 | 含 `support`（支撑器材：深蹲架/训练凳/单杠） |
| `form` | `EquipmentForm` | barbell/dumbbell/cable/selectorized/…（M1-3 起加 `box`/`mat`/`accessory`） |
| `targetMuscleIds` | `MuscleId[]` | **通用载荷留空**（杠铃不"针对"某块肌肉） |
| `setup` | `string[]` | 调节步骤，按操作顺序 |
| `safetyNotes` | `string[]` | 只写具体风险，禁止"注意安全" |
| `alternativeIds` | `EquipmentId[]` | 没有这台器械时的替代 |
| `usage` | `Provenance` | 用法出处 |

### 3.3 Exercise（动作，瘦核心）

| 字段 | 类型 | 说明 |
|---|---|---|
| `pattern` | `push\|pull\|squat\|hinge\|carry\|rotate` | 训练计划编排的真正单位 |
| `plane` | `sagittal\|frontal\|transverse` | 防止计划长期缺某一平面 |
| `isCompound` | `boolean` | 复合/孤立 |
| `primaryMuscleIds` / `secondaryMuscleIds` | `MuscleId[]` | 单向拥有 |
| `equipmentIds` | `EquipmentId[]` | 一个动作可有多个器械变体 |
| `instructions` / `safetyNotes` | `string[]` | 要领按执行顺序；安全提示只写具体风险 |
| `data` | `Provenance` | **M1-2 起新增**，120 条全部 `verified:false` + note「编辑内容，非权威来源」；界面亮「编辑内容」角标 |

**动作有自己的详情页**（步骤 4.5 从"附属展示"升格为独立页）：`/exercises` 列表 +
`/exercises/[slug]` 详情。理由不是"想多做一页"，而是它同时被肌肉页和器械页引用、
自己又有模式/平面/复合三个轴 —— 塞进任何一方都是寄人篱下。

### 3.4 Food / MealTemplate（食物 / 餐食）

| 字段 | 类型 | 说明 |
|---|---|---|
| `macrosPer100g` | `{ kcal, proteinG, carbG, fatG, fiberG? }` | 每 100g 可食部 |
| `servingLabel` | `string` | "1 个约 50g"，只做文字，不换算 |
| `data` | `Provenance` | 食物全部 `verified:true`，`sourceRef` 指 USDA FDC 条目（fdcId + 官方英文名 + nutrients 页 URL）；200 条里 199 条 SR Legacy、1 条 Foundation |
| `MealTemplate.items` | `{ foodId, grams }[]` | 只存外键 + 克数，不复制营养素 |
| `MealTemplate.targetKcal` | `number \| null` | 只做**漂移探测器**：由脚本按 USDA 真值算出后写入，手改会让单测红 |

餐食合计热量由 `resolveMealItems()` + `sumMacros()` 现算，**不落库**；`tests/unit/meals.test.ts` 每次比对 `targetKcal` 与实算值。

### 3.5 JournalStore（日志，第 6 步实现存储）

```ts
interface JournalStore {
  version: number;
  workouts:     Record<LogId, WorkoutLog>;
  dietEntries:  Record<LogId, DietLogEntry>;
  bodyMetrics:  Record<LogId, BodyMetric>;
  routines:     Record<LogId, Routine>;
}
```

归一化成 `Record<Id, Entity>` 而不是数组：按 id 更新是一条赋值，数组要 find+map，
列表排序一改就容易写错。`WorkoutSet` 里存 `exerciseId` 外键，不存动作名快照——
快照听着安全，实际会导致改名后同一动作在日志里出现两个版本。

`WorkoutLog` 额外有 **`revision: number`**（M2-1b 起）：从 1 开始，每次保存 +1，
撤销删除恢复原版本号；**只存不用**，当前没有"查看历史"界面。
留着它是给 M3 接后端留的钩子——那时 `(id, revision)` 就是版本主键，
没有这一列，旧数据只能一律按 1 处理，分不清"从没改过"和"改过但没记录"。
旧数据的兼容是惰性的：`coerce()` 读到缺 `revision` 的记录按 1 补齐，不做一次性整体迁移。

### 3.6 Routine / RoutineItem（训练计划，M2-4）

```ts
interface RoutineItem {
  exerciseId: ExerciseId;
  targetSets: number;   // 目标组数
  targetReps: number;   // 每组次数
  note: string | null;
}

interface Routine {
  id: LogId;
  name: string;
  note: string | null;
  items: RoutineItem[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  revision: number;
}
```

三条刻意的设计：

- **计划里没有 `weightKg`**：重量取决于当天状态、器械和热身，写死只会让人照抄或忽略。
  从计划开练时组次摊成一行一组，**重量留空、必须当场填**（表单提交前专门拦空值。
  `Number("") === 0` 会把"没填"静默当成"自重"）。
- **计划是模板，训练是实例**：保存一次训练不会反写计划。一次状态差的训练不该变成新模板。
- **一个动作一行**（`normalizeRoutineItems` 拒重复 `exerciseId`）：允许重复的话，
  摊平顺序就变成"猜哪一行先练"，这种猜法没有正确答案。

`routines` 是 M2-4 新增的一栏：老 store 里没有这个键，`coerce()` 读成 `{}`——
不需要迁移函数，也不需要提升 `version`。

## 4. 关系图

```
Muscle  ←── targetMuscleIds ──  Equipment
   ↑                                 ↑
   └── primary/secondaryMuscleIds ── Exercise ── equipmentIds ──┘

Food  ←── foodId + grams ── DietLogEntry ──→ MealSlot
MealTemplate ── items: { foodId, grams }[] ──→ Food

WorkoutSet.exerciseId ──→ Exercise（只存外键）
```

## 5. 已校对 / 未校对（诚实度机制）

| 状态 | 数据 | 页面表现 |
|---|---|---|
| 已校对 | 肌肉 60 块全部有出处（阶段一 25 块 StatPearls / Gray's；M1-1 新增 35 块逐条可回查：Wikipedia / TeachMeAnatomy / Loyola / Wheeless / OpenStax） | 正常显示 + 出处 |
| 未校对 | 新增肌肉在补到出处之前，三项解剖字段为 `null`、`anatomy.verified=false` | 显示「待校对」，**不填猜测值**（当前样本数 0，机制保留） |
| 编辑内容 | 动作要领、器械用法：编辑整理的通用做法，`verified=false` + note | 卡片与详情页右上角「编辑内容」角标 |
| 示例值 | 食物营养数据已换 USDA 真值（`verified=true` + fdcId） | 卡片右上角显示「USDA」徽标 |

设计意图：宁可让用户看到"这里还没校对"，也不要让他把编造的数字当权威。
营养与解剖数据在真实产品里是会引发投诉甚至伤害的类别。

## 6. mock 数据规模（截至步骤 5.5）

| 集合 | 条数 | 说明 |
|---|---|---|
| muscles | 25 | 全部 25 条解剖已校对；新增 20 块以 StatPearls 为出处 |
| equipment | 14 | 含 8 台"通用载荷"（targetMuscleIds 为空） |
| exercises | 32 | 六种模式全覆盖，复合 16 / 孤立 16 |
| foods | 14 | 覆盖 7 个食物类别，全部 USDA FDC 真值 |
| meals | 4 | 早/午/练前/练后 |

## 7. 取数约定（改这里要三思）

1. 仓储函数**一律返回 Promise**，即使 mock 是同步的。这样换后端时调用方一行不改。
2. 返回 `readonly` 数组，防止页面顺手 `push` 污染"数据库"。
3. 页面禁止 `import "@/data/mock"`。一期靠约定，二期可用 eslint `no-restricted-imports` 卡死。
4. 服务端组件 `await` 取数后作为 props 传给客户端组件——客户端不直接取数。
