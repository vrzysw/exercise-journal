# 步骤 5 · 健身用餐

**完成度 96%** · 范围：食物库 + 餐食组合 + 餐食详情。含一条用户新增的硬约束：
**所有数据必须来自官方认可来源，禁止臆造。**

---

## 1. 路由

| 路径 | 类型 | 说明 |
|---|---|---|
| `/nutrition` | 列表页 | 餐食组合 + 食物库，三轴筛选（餐次 / 类别 / 适用性） |
| `/nutrition/meals/[slug]` | 详情页 | 20 组餐食（四档目标 × 五个餐位）：组合明细、逐项克数与营养、合计、目标对比 |

**食物没有详情页**（第 4.5 步问题 5.3 经用户裁决：食物各自开一页是空房间；M1-4 扩到 200 条后这个判断反而更成立——200 页翻起来比筛选更累）。
`ROUTES.food()` 仍在表里但**没有任何页面链接到它**，`audit:links` 证明无死链。

---

## 2. 数据来源（本步最重要的部分）

| 项 | 决定 |
|---|---|
| 主数据源 | USDA FoodData Central |
| 199 条食物 | SR Legacy（USDA 历史实验室实测值），由 `scripts/usda-csv.mjs` 从官方 CSV 批量抽取（M1-4 扩到 200 条后 199 条走这条路） |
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

阶段一快照（库里有 14 条时）：增肌 5 / 减脂 9 / 中性 3，其中 4 条带双标签。**扩充到 200 条之后是** 增肌 55 / 减脂 115 / 中性 76（其中 46 条两项都占），分布表与逐类统计见 §8.2。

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

`targetKcal` 是**设计意图**，不是计算结果。当前 20 组的值全部由 `.cache/m1-4-meals.mjs` 按 USDA 真值算出后写入（不手填），
所以页面显示"与目标一致"——它真正的用途是**漂移探测器**：
哪天营养数据被修正，卡片上会立刻出现"实算比目标多/少 X kcal"。
不允许改它去凑数。

---

## 6. 已知限制

1. 食物没有详情页（裁决结论，非遗漏）。
2. 没有「按目标热量自动配克数」——需要体重、目标、活动量，不属于本阶段。
3. 没有替换建议（米饭换红薯这类）。
4. 餐食组合共 20 组（四档目标 × 五个餐位），都是中国饮食习惯下的粗配，不是营养师开的方案。
5. 不替整餐打增肌/减脂标签：详情页只统计"几项食材带哪个标签"。
   试过"全部食材都增肌才算增肌餐"，结果高蛋白午餐因 5g 橄榄油被打成不适用——一餐适不适合取决于配比，不是餐的属性。
6. `.cache/` 里的 USDA 数据集不入库（30MB+），已加进 `.gitignore`。

---

## 7. 验收证据（阶段一第 5 步的快照，数字已过期，最新见 §8.6）

| 项 | 结果 |
|---|---|
| `npx tsc --noEmit` | exit 0 |
| `npm run check:data` | 肌肉 10 / 器械 14 / 动作 17 / 食物 14 / 餐食 4；✓ 无悬空引用、无重复 id；fitFor 无冲突 |
| `npm run audit:links` | 内部链接 52 条、**死链 0**、控制台错误 **0** |
| `npm run audit:layout` | 8 路由 × 3 视口（390/768/1440）无横向溢出 |
| 路由状态 | `/nutrition` 200、`/nutrition/meals/high-protein-lunch` 200 |
| 筛选实测 | `?fit=neutral` → 3 条（米饭 / 燕麦片 / 橄榄油）；`?slot=breakfast` → 1 组 |
| 截图 | `.shots/step5-nutrition-1440.png`、`step5-nutrition-390.png`、`step5-neutral-1440.png`、`step5-meal-1440.png`、`step5-meal-390.png` |

---

## 8. M1-4：食物 14 → 200、餐食 4 → 20

### 8.1 200 条怎么来的（全程离线，不走 API）

1. 官方 CSV 早已在本地：`.cache/sr_legacy/FoodData_Central_sr_legacy_food_csv_2018-04/`（`food.csv` 0.76 MB + `food_nutrient.csv` 34.7 MB，不入库，`.cache/` 已在 `.gitignore`）。
2. 先按 `food_category_id` 把每个类目的**全部**候选条目导出成文本（牛肉 954、蔬菜 814、禽 383、水果 355、猪 336、乳蛋 291、豆 290、鱼 264、油脂 216、谷物 181、坚果 137……），对着真实条目名挑，而不是对着记忆里的"鸡胸肉"猜正则。
3. 186 条新条目写成 `{ 键, 中文名, 官方英文名片段, 紧正则, 类别, 份量 }` 清单，脚本用**整串锚定**的正则去 `food.csv` 里匹配，命中后取同 `fdc_id` 的 5 个营养素（`1008/1003/1005/1004/1079`）。
4. 数字落库规则与初版一致：`kcal` 取整、其余保留 1 位小数、`fiberG` 缺省记 0；`fitFor` 由脚本按 §4 的阈值**现算**，`tags` 由规则推，人只负责"选哪条食物"和"中文名怎么说"。

**首轮 28 条没匹上**，原因几乎都是官方条目名比想象的长（`Includes foods for USDA's Food Distribution Program`、`from roasted and toasted kernels (most common type)`、`drained solids` 之类），全部靠查导出的 dump 改准。**这正是"先导出候选再写正则"的价值**——靠脑补写的正则会把"牛肉，生"匹到"牛肉，熟，冷冻"。

几条明确的替换与理由：

| 想要 | 实际入库 | 为什么 |
|---|---|---|
| 肋眼牛排 | `Beef, ribeye cap steak, ... raw` | SR Legacy 没有整块 ribeye 生重条目，只有 cap steak |
| 羊腰肉排 | `Lamb, loin, separable lean and fat, trimmed to 1/8" fat, choice, raw` | 同上，按"允许的脂肪修剪层"取最近的一条 |
| 葡萄干 | 杏干 `Apricots, dried, sulfured, uncooked` | SR Legacy 的 raisins 条目数值缺口大，杏干是同类干燥水果里最干净的一条 |
| 玉米片 / 格兰诺拉 | WEETABIX 全麦麦片 / QUAKER 100% Natural Granola | 只收官方条目名能整串对上的，不拿同类项顶替 |
| 酪蛋白粉 | `Beverages, ABBOTT, EAS whey protein powder` | SR Legacy 没有 casein 条目，标清是乳清蛋白粉，不假装 |

### 8.2 落地分布（200 条）

| 分类 | 条数 | | 适用性 | 条数 |
|---|---|---|---|---|
| protein | 60 | | 标增肌 | 55 |
| carb | 41 | | 标减脂 | 115 |
| vegetable | 34 | | 两项都标 | 46 |
| fat | 22 | | 一条不标（中性） | 76 |
| fruit | 22 | | 有标签合计 | 124 |
| dairy | 16 | | 校验 | 124 + 76 = 200 |
| supplement | 5 | | | |

### 8.3 抽检 20 条（用户批准的"脚本全自动 + 抽 20 条人工核对"）

抽检脚本**不复用生成器的中间产物**：直接读落库的 `src/data/mock/foods.ts`，随机抽 20 条，再独立扫一遍 `food_nutrient.csv` 重算五个数字来比对。

```
抽检 20 条（其中 0 条属于 Foundation、不在 CSV 内），不一致 0 条；库内解析到 200 条带 fdcId。
```

抽到的样例：`f-strawberries #167762 32kcal`、`f-cod #171955 82kcal P17.8`、`f-beef-ground-85 #171796 215kcal`、`f-tofu-firm #172475 144kcal P17.3`……全部与 CSV 一致。
**鸡胸肉 #2646170 是 Foundation 条目，不在 SR Legacy CSV 里**，抽到时会跳过交叉复核（脚本会打印 `⋯ 跳过`，不留"假通过"）。

### 8.4 一条真实的错，被 check-data 抓到了

第一版把 `maltodextrin`（麦芽糊精）匹到了 `Beverages, Protein powder whey based`，于是 FDC #173180 被两条食物共用：

```
WARN FDC 共用：FDC #173180 被 2 条食物共用：f-whey-protein, f-maltodextrin
```

改成 `Cereals, farina, enriched, quick (1-3 minutes), dry`（麦片糊干粉，碳水类）后归零。**这类"两条不同食物指向同一个 FDC 条目"的错误，人眼扫 200 行看不出来，必须靠脚本。**

### 8.5 餐食 4 → 20 与 targetKcal

- 四档目标（减脂 / 维持 / 增肌 / 耐力）× 五个餐位（早餐 / 午餐 / 晚餐 / 练前 / 练后），id `mt-cut-breakfast` … `mt-endurance-post-workout`，slug 去掉 `mt-` 前缀。
- `targetKcal` **一个都不手填**：脚本解析 `foods.ts` 拿到每条食物的 kcal，按 `round(kcal × 克数 / 100)` 加总后写进去。20 个值：减脂 287/402/344/178/425，维持 538/561/585/317/493，增肌 897/852/829/509/805，耐力 624/748/797/417/621。
- 它的用途仍是 §5 说的"漂移探测器"：`tests/unit/meals.test.ts` 每次都用 `resolveMealItems + sumMacros` 重算一遍，对不上就红。

### 8.6 单测与验收证据

| 项 | 结果 |
|---|---|
| `tests/unit/foods.test.ts` | 6 条：200 条且 id/slug 不重；每条带 `sourceRef.url` 与 `USDA FDC #`；数字与中文名非空；**fitFor 与阈值现算一致**（`fitForNote` 例外跳过）；七个分类都有条目；同一 fdcId 不重复 |
| `tests/unit/meals.test.ts` | 6 条：20 条且 id/slug 不重；四档各 5 条；五个常用餐位各 ≥4 条；item 指向真实食物且克数 > 0；**targetKcal == 实算值**；note ≥ 15 字 |
| 红验证 | 把 `mt-cut-breakfast` 的 287 改成 286、把 `f-beef-ground-93` 的 fitFor 清空 → 2 failed（`mt-cut-breakfast: 目标 286kcal，实算 287kcal`、`f-beef-ground-93: 写的是 []，按数字应是 [muscle-gain,fat-loss]`），还原后 12/12 绿 |
| `npm run verify` | exit 0（lint + tsc + check:data + **66 条单测**） |
| `npm run build` | exit 0，首屏仍 103 kB，餐食详情页静态生成 20 条 |
| 生产服务实测 | `/nutrition` 200、食物卡片 **200**（`<article>` 计数 200）；`/nutrition/meals/cut-breakfast` 200 且显示 `kcal 287`（与 targetKcal 一致） |
| `npm run audit:links` | 内部链接 254 条、**死链 0**、控制台错误 **0** |
| `npm run audit:layout` | 12 路由 × 3 视口（390/768/1440）全过，无横向溢出 |
| `npm run check:data` | 肌肉 60 / 器械 40 / 动作 120 / **食物 200** / **餐食 20**；200/200 可追溯，0 ERROR 0 WARN |

### 8.7 生重 / 熟重：这一版的口径（用户批准保留熟制条目）

200 条里有**一批是熟制条目**（煮意面、熟藜麦、熟糙米、燕麦片、金枪鱼罐头等），USDA 对这些食物的官方描述本身带 "cooked" / "dry" / "canned"。规矩写死在这里，别让它们变成一笔糊涂账：

1. **`macrosPer100g` 是 USDA 那个条目本身的口径**，不是我们换算出来的。条目写 `Pasta, whole-wheat, cooked`，数字就是熟重的每 100 g；写 `Rice, brown, long-grain, cooked`，也是熟重。界面上的 `servingLabel` 与餐食克数都按这个口径理解。
2. **不偷偷换算成生重**。生米 100 g 煮成熟饭约 250–300 g，硬换算会造出一个"USDA 从来没测过"的数字——那比标错口径更糟。
3. **不把熟重标成生重**。凡是熟制 / 干制条目，`nameZh` 明写后缀：熟制写「（熟）」（如「糙米饭（熟）」「全麦意面（熟）」「藜麦（熟）」），干制写「（干）」（如「燕麦片（干）」），生重写「（生）」（如「扁豆（生）」），即食谷物写「（即食·干）」（如「格兰诺拉麦片（即食·干）」）。`tests/unit/foods.test.ts` 有一条不变量盯着这件事：USDA 描述里带 `cooked` / `dry` / `ready-to-eat` 的条目，中文名必须带「熟 / 煮 / 干 / 烤 / 炒 / 即食」之一，否则单测红（M1-5 收尾时正是它逼着给格兰诺拉麦片补上「（即食·干）」）。
4. **餐食里混用两种口径时，克数是"端上桌的重量"**（熟重）。所以一份"糙米 150 g + 鸡胸 120 g"指的是饭 150 g、肉 120 g，与大多数人的称量习惯一致。
5. 想做生重换算的那一天，得先补一张"生 ↔ 熟 出品率"表并逐条标注来源，否则不许在代码里偷偷乘系数。

> 一句话：**哪个体重口径由 USDA 条目决定，我们只负责把「生 / 熟」写进名字里，不负责替它换算。**

### 8.8 按营养素反查（`docs/17` #17 落地）

**问题**：200 条食物按「类别 × 适用性」筛还不够。真实问题是「蛋白 ≥ 20g / 100g 的有什么」——这不是分类，是数值条件。

**做法**（刻意只用前端筛选）：

- `src/domain/nutrition.ts` 新增 `MacroFilter` 与 `matchesMacroFilter(food, filter)`：**纯函数**，条件一律是**每 100g** 口径，与卡片上显示的数字同一口径；两个条件同时给就是「且」。
- 判定细节：`undefined` / `null` 表示「不加这个条件」；`0` 是有效条件（等价于不过滤）；**数字缺失或 NaN 一律判不满足、而不是放行**——放行会让「蛋白 ≥ 20」的结果里混进没有蛋白数据的条目，比漏掉更误导。
- `/nutrition` 读两个 URL 参数 `minProtein` / `maxKcal`，只接受有限非负数，非法值当没填（不报错、也不会被悄悄当成 0）。页面上的表单是普通 `GET` 表单，条件因此**可分享、可返回、刷新不丢**；页面会明写「当前：蛋白 ≥ 20g · 热量 ≤ 150kcal」。
- 200 条的量级不需要服务端索引：前端一次 filter 的耗时远小于一次往返。等条目涨到 2000 条再考虑服务端筛选（`docs/17` #17 里已写明这个升级条件）。

**守门测试**：`tests/unit/nutrition-filter.test.ts` 13 条（边界：等于门槛算通过、差一点不通过、两条件取交、null/0/NaN）；`tests/e2e/nutrition-filter.spec.ts` 2 条（URL 条件生效且结果变少、纯脂肪的橄榄油被挡掉；表单提交后地址栏带参数、刷新后条件还在）。

**红验证**（`.cache/m-foodfilter-red.mjs`）：把蛋白门槛放宽成 `proteinG >= minProtein - 100`、把热量上限取反成 `>=` → 单测 **4 failed**、e2e **1 failed**（橄榄油又出现了）；还原后 361 单测 + 53 e2e 全绿。

**已知限制**：只有蛋白与热量两个维度；碳水 / 脂肪 / 纤维的阈值留给真正有人用的时候再加（加一个维度就是加一个输入框，界面会先变笨重）。


