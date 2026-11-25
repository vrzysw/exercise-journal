# 步骤 4.5 · 动作库（附属库）

> 这一步不在用户给定的 7 步计划里，是第 4 步报告的问题 5.3 被批准后新增的。
> 同时收尾一件事：**食物必须记录"是否适合增肌/减脂"**（第 4 步报告 5.1 被否决后的替代方案）。

## 1. 为什么动作库要单开一页

第 4 步之前，动作只是肌肉详情页与器械详情页里的"一行字"。问题很具体：

- 用户看到"胸大肌 → 杠铃卧推"想知道这个动作怎么做，点不动；
- 一个动作同时属于肌肉、器械两条线上，塞进任何一条线的详情页都只能讲一半；
- 动作自身的维度（模式 / 平面 / 复合-孤立 / 难度）不属于肌肉也不属于器械。

所以它是**四大方向之外的附属库**：不占导航一级入口（导航仍是 01–04），
但从肌肉页、器械页都能点进来，也能从动作页反向点回肌肉和器械。

路由（`src/lib/routes.ts`）：

| 路由 | 说明 |
|---|---|
| `/exercises` | 动作库列表：模式 / 主发力肌群 / 难度 三轴筛选 |
| `/exercises/[slug]` | 动作详情：要点、安全注意、发力分配、所需器械 |

`ROUTE_COUNT` 由 `Object.values(ROUTES).length` 算出（当前 **17**），
首页统计栏已改成读它，加路由不会再出现"首页说 15 条、实际 17 条"的漂移。

## 2. 筛选契约

| 轴 | 参数 | 取值 | 多选 |
|---|---|---|---|
| 模式 | `pattern` | push / pull / squat / hinge / carry / rotate | 否 |
| 主发力肌群 | `group` | chest / back / shoulder / arm / abdomen / glute / thigh / calf | 否 |
| 难度 | `level` | beginner / intermediate / advanced | 否 |

- 与肌肉页、器械页一致：**筛选走 URL，组件无 useState**（`FilterRow`）。
- 非法参数忽略该轴，不返回 404（与肌肉页同一套校验函数写法）。
- `group` 只看 `primaryMuscleIds`：**主发力才算"练这个肌群"**，协同不算。
  页面上把这句写出来了，因为"硬拉为什么不显示在背下面"是必然被问的问题。

列表按模式分组，组内复合动作在前（复合动作更值得先看），组头带英文枚举名与数量。

## 3. 组件边界

| 文件 | 职责 |
|---|---|
| `src/features/exercises/ExerciseCard.tsx` | 卡片：模式·平面 / 复合-孤立徽标 / 中英文名 / 主发力 chips / → |
| `src/features/exercises/index.ts` | 唯一出口 |
| `src/app/exercises/page.tsx` | 路由壳 + 筛选 + 分组 |
| `src/app/exercises/[slug]/page.tsx` | 详情：Execution / SafetyNotes / Muscles / Equipment |

`SafetyNotes` 已从 `features/equipment/` 上提到 `src/components/ui/SafetyNotes.tsx`
（props `{notes, className?, title?, emptyText?}`）——三个模块都要用，
留在某个 feature 里会让另外两个模块反向依赖，正好违反"feature 只出不进"。

## 4. 关系反查（现在全部可点）

| 从 | 到 | 实现 |
|---|---|---|
| 肌肉详情 → 动作详情 | `listExercisesForMuscle` + `RelationItem.slug` | `<Link href={ROUTES.exercise(slug)}>` |
| 器械详情 → 动作详情 | `listExercisesForEquipment` | 同上 |
| 动作详情 → 肌肉详情 | `resolvePrimaryMuscles` / `resolveSecondaryMuscles` | `MuscleRow`：主发力橙框、协同灰框 |
| 动作详情 → 器械详情 | `resolveEquipment` | 列表项链接 |

第 3 步遗留的两个"动作不可点"说明文案已删除，替换为"动作条目现在可点开"。

## 5. 数据诚实度

- 动作条目没有百分比发力分配，页面明说不排百分比："没有实测就没有百分比，编一个数字比不给更糟。"
- 已知枚举妥协写进了 `src/domain/exercise.ts` 注释：侧平举归 `push`、平板支撑归 `carry`，
  真实作用面靠 `plane` 区分，不扩张模式枚举。
- `安全注意` 为空时显示"不是没有风险，是还没写"，不是留空。

## 6. 食物适用性（`Food.fitFor`）

用户否决了"不标增肌/减脂"的建议，改为**必须记录**。落地方式：

```ts
type FoodSuitability = "muscle-gain" | "fat-loss";
interface Food { /* … */ fitFor: FoodSuitability[]; fitForNote?: string }
```

判定准则（写在 `src/domain/nutrition.ts` 注释里，并写进 `check-data.mjs` 反向验算）：

- `muscle-gain`：每 100 kcal ≥ 9 g 蛋白（蛋白密度优先，且不靠热量堆出来）
- `fat-loss`：`kcal ≤ 120`，或（蛋白密度 ≥ 8 且 ≤ 200 kcal），或（纤维 ≥ 3 g 且 ≤ 200 kcal）
- **空数组合法**：橄榄油标 `[]`，页面显示"中性食材"，不硬塞进任一栏
- 干重 / 熟重、一份的量与 100 g 差异较大时用 `fitForNote` 说明（燕麦、牛油果、乳清蛋白粉）

200 条食物的标注结果（M1-4 扩充后实测统计）：标增肌 55 条、标减脂 115 条、两项都占 46 条、一条标签都没有的「中性食材」76 条
（`55 + 115 - 46 = 124` 条有标签，`124 + 76 = 200`）。
`npm run check:data` 与 `tests/unit/foods.test.ts` 会反向验算标注与数字是否自相矛盾，
写了 `fitForNote` 的例外条目（燕麦、牛油果、乳清蛋白粉等）跳过这条验算。

`/nutrition` 页把 Fit 轴和这几个计数都显示出来了（增肌/减脂/中性各多少条，随数据自动变）——
字段落地了就得让人看见，不能只躺在 mock 文件里。

## 7. 已知限制

- 没有动作图片 / 动图。
- 没有 `/exercises` 的一级导航入口（按设计：它是附属库，靠交叉引用进入）。
- 动作数据 32 条，仍远少于真实动作库；扩到多大属于内容补全的事，不是结构问题。
- 未跑 `next build`（留给第 7 步，避免与 dev 抢 `.next`）。

## 8. 验收证据（阶段一第 4.5 步实测 · 数字是当时的快照）

> ⚠️ 本节数字是**阶段一第 4.5 步**（动作库刚单开页）时的：32 条动作、器械 14、食物 14。M1-2 之后是 120 条动作（复合 62 / 孤立 58），当前数字看 §9.5 的验收表；这里保留原样以保可追溯。

| 项 | 结果 |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run check:data` | 肌肉 25 / 器械 14 / 动作 32 / 食物 14 / 餐食 4；无悬空引用、无重复 id/slug |
| `npm run audit:links` | 内部链接 48 条，**死链 0**，控制台错误 **0** |
| `npm run audit:layout` | 8 路由 × 3 视口（390/768/1440）无横向溢出 |
| `/exercises` | 32 个动作、6 组模式、复合 16 / 孤立 16 |
| `/exercises/dip` | 200，主发力 胸大肌+肱三头肌，协同 三角肌，器械 双杠 |
| `/exercises/nope-xyz` | 404 |
| 截图 | `.shots/step4b-exercises-grouped.png`、`step4b-exercise-detail-1440.png`、`step4b-nutrition-1440.png` |

## 9. M1-2：动作 32 → 120

阶段一结束时 32 条，六个模式严重偏科（push 9 / pull 7 / squat 5 / hinge 5 / carry 4 / rotate 2），
计划编排根本排不出均衡的一周。M1-2 补到 120 条，分布 **push 22 / pull 22 / squat 20 / hinge 20 / carry 18 / rotate 18**。

### 9.1 补的是哪一类

不是「每个肌群再来一个」，而是按**六个模式各自的完整动作家族**补齐：

- push：上斜/窄握/地雷管/折刀俯卧撑、绳索侧平举与夹胸、肩胛下沉
- pull：各类划船（坐姿/单臂/胸支撑/T 杠）、引体与反向划船、直臂下压、弯举家族、腕屈腕伸、悬垂、肩胛后缩
- squat：前蹲/高脚杯/箱式/宽距/保加利亚/箭步/侧向/单腿、腿屈伸、内收、提踵、踝外翻
- hinge：传统与相扑硬拉、单腿 RDL、早安式、臀桥家族、45° 背伸、反向山羊、架上拉、绳索髋伸/后拉
- carry：农夫走、箱式走、前架位走、过顶走、单侧静提，以及死虫/中空支撑/鸟狗/平板族/悬垂举腿/90-90 呼吸
- rotate：绳索旋转与劈挑、帕洛夫、地雷管旋转、风车、土耳其起立、蚌式与各类髋内外旋、胸椎旋转

**35 条孤儿肌肉全部接上**（`check:data` 的孤儿检查从 35 WARN 归零）：
肩袖四肌走弹力带内外旋，多裂肌/腰方肌走鸟狗与负重行走，内收肌群走宽距深蹲与哥本哈根侧撑，
胫骨前肌/腓骨长肌/胫骨后肌走提踵与踝外翻，膈肌与上下后锯肌走 90-90 呼吸。

### 9.2 分类妥协（延续第 5 节的做法，明写在文件头）

- 踝外翻、胫骨前肌抬脚 → `squat`（下肢单关节，与提踵同族）
- 侧卧/站姿髋外展、蚌式 → `rotate`（冠状面/水平面控制，不是蹲）
- 呼吸练习（90-90）→ `carry`（躯干控制族，与鸟狗/死虫同族）

硬塞给肩胛动作会写错（上/下后锯肌是呼吸辅助肌），所以宁可挂在躯干控制组并写明理由。

### 9.3 出处：这次不假装权威

动作要领是编辑整理的通用做法，逐条找原文既不现实也更像造假。所以：

```ts
interface Exercise { /* … */ data: Provenance }   // 与肌肉的 anatomy 同一套类型
const editorial: Provenance = { verified: false, note: "编辑内容，非权威来源" };
```

120 条**全部** `data: editorial`；卡片右上角与详情页头部显示「编辑内容」角标，详情页动作要点下方补一句说明。
等以后某批动作真有教材原文可引，再把那几条单独改成 `verified: true` —— 类型和 UI 都已经准备好了。

### 9.4 新增的 6 条单测（`tests/unit/exercises.test.ts`）

不写死条数，只锁**结构性不变量**：

1. 六个模式每个 ≥ 15 条（计划才排得出来）
2. 每条要领 ≥ 3 条、安全提示 ≥ 1 条
3. 没有任何一条 `data.verified === true`（防以后有人偷偷把角标关掉）
4. 每条主发力非空，且引用的肌肉/器械 id 真实存在
5. 60 块肌肉没有孤儿

红验证做过两次：删掉 `x-tibialis-raise` 一条要领 → 单测红；把 `x-wall-slide` 改成 `verified: true` → 单测红。

### 9.5 验收证据（M1-2）

| 项 | 结果 |
|---|---|
| `npm run check:data` | 肌肉 60 / 器械 14 / 动作 120 / 食物 14 / 餐食 4；0 ERROR **0 WARN** |
| `npm run verify` | exit 0（lint + tsc + check:data + **48 单测**） |
| `npm run build` | exit 0，静态页 213，首屏 103 kB |
| `/exercises` | 卡片 120；`?pattern=` 六个筛选 22/22/20/20/18/18 |
| `/exercises/dead-bug` | 200，「编辑内容」角标 + 说明句都在 |
| `npm run audit:links` | 212 条内部链接，死链 0，控制台 0 错 |
| `npm run audit:layout` | 12 路由 × 3 视口，scrollWidth 均等于视口宽 |
