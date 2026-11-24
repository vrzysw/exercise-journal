# 步骤 4 · 健身器械模块

> 目标肌群 × 阻力类型双轴检索，详情承载调节步骤、可用动作、安全注意与替代方案。
> 本文件记录本步骤的**契约**与**判断依据**，不是使用说明。

## 1. 路由

| 路由 | 组件 | 职责 |
|---|---|---|
| `/equipment` | `src/app/equipment/page.tsx` | 三轴筛选（阻力 / 目标 / 难度）+ 按阻力类型分组 |
| `/equipment/[slug]` | `src/app/equipment/[slug]/page.tsx` | 详情；`generateStaticParams` 预生成 14 条 |
| `/equipment/nope` | — | `notFound()` → 404 |

筛选全部走 URL searchParams，`FilterRow` 是**纯链接**组件（无 state、无 hydration）。
结果可分享、可刷新、可索引；接 Supabase 后是一条 `where` 而不是前端 filter。

## 2. 筛选契约

| 参数 | 取值 | 非法值行为 | 说明 |
|---|---|---|---|
| `resistance` | `free-weight` `machine` `bodyweight` `band` `cardio` `support` | 忽略该轴（不 404） | 展示顺序固定为 自由重量→固定器械→自重→弹力→有氧→支撑器材 |
| `target` | 8 个 `MuscleGroupId` 或字面量 `none` | 忽略该轴 | `none` = 通用载荷（`targetMuscleIds` 为空） |
| `level` | `beginner` `intermediate` `advanced` | 忽略该轴 | 「上手门槛」，不是效果好坏 |

`target` 的判定是**推导**：`equipment.targetMuscleIds → muscle.group → 是否等于所选肌群`。
器械本身不存 `muscleGroup`，避免同一事实存两份、改一处忘另一处。

## 3. 组件边界

| 文件 | 职责 | 不具备的能力 |
|---|---|---|
| `features/equipment/EquipmentCard.tsx` | 单台器械卡片 | 不自己查仓储（`targetMuscles` 由列表页解析一次传进来） |
| `features/equipment/EquipmentSection.tsx` | 一个阻力类型 = 小标题 + 网格 | 不排序、不筛选 |
| `features/equipment/SafetyNotes.tsx` | 安全注意独立成块 | 不与"调节步骤"混排（见下） |
| `app/equipment/page.tsx` | 取数、筛选、分组、空状态 | 不含卡片内部样式 |

**为什么安全注意必须单独成块**：器械页最常见的写法是把安全提示塞进步骤列表第 4 条，
用户按顺序操作时会把它当成又一次"调节"，而不是"停下来别做"。
呈现位置本身就是信息的一部分。

## 4. 数据诚实度

本步骤发现并修正了两处**自相矛盾**的数据，值得记下来：

1. **壶铃**原本标了 `targetMuscleIds: [臀大肌, 竖脊肌]`。但壶铃摆荡练臀是**动作**决定的，
   换一个动作就换肌群——和杠铃同理，属于通用载荷。已清空。
2. **可调训练凳**原本标了 `[胸大肌, 三角肌]`。凳子定义的是姿势不是动作，已清空。

现在收敛成一条可执行的规则（写进 `mock/equipment.ts` 头部注释）：

> `targetMuscleIds` 只给「器械本身决定了训练动作与目标肌群」的器械：
> 固定轨迹器械（龙门架 / 高位下拉 / 腿举）、自重台架（单杠 / 双杠 / 罗马椅）。
> 自由载荷（杠铃 / 哑铃 / 壶铃 / 弹力带）与支撑器材（架 / 凳）一律为空。

同时补了 2 台 **bodyweight** 器械（罗马椅、双杠）和 2 个对应动作（山羊挺身、双杠臂屈伸），
原因是：筛选轴里的 `resistance=bodyweight` 与 `level=advanced` 当时都是**永远查不到结果**的死选项。
一个点开必然是空的筛选项，比没有这个筛选项更糟。

## 5. 关系反查

单向拥有，不双向落库：

```
equipment.targetMuscleIds  → 肌肉详情页「关联器械」
exercise.equipmentIds      → 器械详情页「可用动作」
equipment.alternativeIds   → 器械详情页「可替代器械」（自引用）
```

器械详情页里的动作条目**不可点击**（第 3 步 5.2 决定，与肌肉详情页保持一致）：
动作库有自己的 `pattern` / `plane` 轴，值得单开一页，本阶段不硬塞。

## 6. 已知限制

- 无器械图片（`imageRef` 全为 `null`）。
- `e-smith-machine` / `e-kettlebell` / `e-treadmill` 在示例库里没有任何动作引用，
  详情页会显示"还没有用到这台器械的动作"——是内容缺口，不是 bug。
- 难度枚举只有 3 档，且与动作难度共用 `Difficulty` 类型；
  若将来器械要单独的"上手难度"量表，需要拆成两个类型。

## 7. 验收证据

| 检查 | 结果 |
|---|---|
| `npm run typecheck` | exit 0 |
| `npm run check:data` | 器械 14 / 动作 17，无悬空引用、无重复 id/slug |
| `npm run audit:links` | 内部链接 30 条，**死链 0**（第 3 步遗留的 2 条已由本步骤关闭） |
| `npm run audit:links` | 控制台错误 **0**（favicon 404 已在步骤 3 修复） |
| `npm run audit:layout` | 器械相关 5 路由 × 3 视口（390/768/1440），横向溢出 0 |
| 筛选实测 | 全量 14 / `resistance=machine` 4 / `resistance=bodyweight` 2 / `target=chest` 3 / `target=none` 8 / `level=advanced` 1 |
| 空状态 | `target=abdomen&level=advanced` 命中空状态，并逐轴给出原因 |
| 404 | `/equipment/nope` → 404 |
