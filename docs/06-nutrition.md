# 步骤 5 · 健身用餐

**完成度 96%** · 范围：食物库 + 餐食组合 + 餐食详情。含一条用户新增的硬约束：
**所有数据必须来自官方认可来源，禁止臆造。**

---

## 1. 路由

| 路径 | 类型 | 说明 |
|---|---|---|
| `/nutrition` | 列表页 | 餐食组合 + 食物库，三轴筛选（餐次 / 类别 / 适用性） |
| `/nutrition/meals/[slug]` | 详情页 | 4 组餐食：组合明细、逐项克数与营养、合计、目标对比 |

**食物没有详情页**（第 4.5 步问题 5.3 经用户裁决：14 条食物各自开一页是空房间）。
`ROUTES.food()` 仍在表里但**没有任何页面链接到它**，`audit:links` 证明无死链。

---

## 2. 数据来源（本步最重要的部分）

| 项 | 决定 |
|---|---|
| 主数据源 | USDA FoodData Central |
| 13 条食物 | SR Legacy（USDA 历史实验室实测值），由 `scripts/usda-csv.mjs` 从官方 CSV 批量抽取 |
| 鸡胸肉 1 条 | Foundation #2646170（**生重**）；理由：SR Legacy 只有熟制鸡胸，而餐食模板按生重记克数 |
| 每条携带 | `fdcId` + 官方英文条目名 + 官方 nutrients 页 URL（`Provenance.sourceRef`） |
| 卡片可见性 | 右上角「USDA」徽标，`title` 显示完整来源串 —— 不允许只在页脚写免责 |
| 抽取产物 | `docs/usda-report.json` |

为什么放弃 API：`DEMO_KEY` 实测约 10 次/小时即 429（第 10 个请求开始失败），
跑不完 14 条；且 v1 版的自动匹配会把「Egg, whole, raw, **frozen, pasteurized**」
「Beef, **New Zealand**, imported」「**Sweet Potato puffs, frozen**」当成目标条目。
CSV 方案同时解决限流与可核对性：脚本先打印全部候选，人选，再抽值。

---

## 3. 增肌 / 减脂适用性（fitFor）

判定规则（写在 `src/domain/nutrition.ts` 注释与 `foods.ts` 头部，两处必须一致）：

```
muscle-gain ← 蛋白密度 ≥ 9 g / 100 kcal
fat-loss    ← kcal ≤ 120
            或（蛋白密度 ≥ 8 且 kcal ≤ 200）
            或（纤维 ≥ 3 g 且 kcal ≤ 200）
```

当前分布（14 条）：增肌 5 / 减脂 9 / 中性 3，其中 4 条带双标签。

**不为了"每行都有标签"硬塞。** 三条中性食材及理由：

| 食物 | 为什么中性 |
|---|---|
| 橄榄油 | 纯脂肪 884kcal，标减脂是误导，标增肌没依据 |
| 米饭（熟） | 130kcal / 纤维 0.4g / 蛋白密度 2.1 —— 两条线都不满足。它可以是减脂主食，但那是"配多少克"的问题 |
| 燕麦片（干） | 379kcal 是干重口径，按每 100g 超过 200kcal 线；按每份看它确实是减脂早餐 —— 为不让同一标签在不同食物上代表不同口径，标中性并写 `fitForNote` |

`scripts/check-data.mjs` 会**反向复算**：标签与数字冲突且没写 `fitForNote` 就报错，
写了就降级为「注」。当前唯一一条提示即燕麦（已写说明）。

`neutral` 只是页面的筛选项值，**不是数据里的值**：数据里 `fitFor[]` 为空即中性。
理由：在类型里加 `neutral` 会让"没标注"和"明确中性"混成一个值。

---

## 4. 组件边界

| 文件 | 职责 |
|---|---|
| `src/features/nutrition/MacroRow.tsx` | 宏量一行，固定顺序 kcal→蛋白→碳水→脂肪→纤维，缺失显示 `—` |
| `src/features/nutrition/FoodCard.tsx` | 食物卡片：来源徽标 + 宏量 + 适用性徽标 + 份量 + `fitForNote` |
| `src/features/nutrition/MealCard.tsx` | 餐食卡片：合计宏量 + "目标 vs 实算"漂移提示 |
| `src/app/nutrition/page.tsx` | 路由壳：筛选解析、取数、分组 |
| `src/app/nutrition/meals/[slug]/page.tsx` | 详情：逐项明细 + 合计 + 说明 + 脚注 |

`MacroRow` 抽出来的理由：食物卡片 / 餐食卡片 / 详情合计三处各写一遍必然漂移，
到时候同一个数字在两页不一样。

仓储新增 `listFoodsBySuitability(suitability: FoodSuitability | "neutral")`；
合计一律走 `sumMacros()`（异步），**卡片不算数**——卡片一旦自己算，就会和详情页算出两个结果。

---

## 5. `targetKcal` 的定位（写死一条规矩）

`targetKcal` 是**设计意图**，不是计算结果。当前 4 组的值已按 USDA 真值回填对齐，
所以页面显示"与目标一致"——它真正的用途是**漂移探测器**：
哪天营养数据被修正，卡片上会立刻出现"实算比目标多/少 X kcal"。
不允许改它去凑数。

---

## 6. 已知限制

1. 食物没有详情页（裁决结论，非遗漏）。
2. 没有「按目标热量自动配克数」——需要体重、目标、活动量，不属于本阶段。
3. 没有替换建议（米饭换红薯这类）。
4. 餐食组合只有 4 组，且都是中国饮食习惯下的粗配，不是营养师开的方案。
5. 不替整餐打增肌/减脂标签：详情页只统计"几项食材带哪个标签"。
   试过"全部食材都增肌才算增肌餐"，结果高蛋白午餐因 5g 橄榄油被打成不适用——一餐适不适合取决于配比，不是餐的属性。
6. `.cache/` 里的 USDA 数据集不入库（30MB+），已加进 `.gitignore`。

---

## 7. 验收证据

| 项 | 结果 |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run check:data` | 肌肉 10 / 器械 14 / 动作 17 / 食物 14 / 餐食 4；✓ 无悬空引用、无重复 id；fitFor 无冲突 |
| `npm run audit:links` | 内部链接 52 条、**死链 0**、控制台错误 **0** |
| `npm run audit:layout` | 8 路由 × 3 视口（390/768/1440）无横向溢出 |
| 路由状态 | `/nutrition` 200、`/nutrition/meals/high-protein-lunch` 200 |
| 筛选实测 | `?fit=neutral` → 3 条（米饭 / 燕麦片 / 橄榄油）；`?slot=breakfast` → 1 组 |
| 截图 | `.shots/step5-nutrition-1440.png`、`step5-nutrition-390.png`、`step5-neutral-1440.png`、`step5-meal-1440.png`、`step5-meal-390.png` |
