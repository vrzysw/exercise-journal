import type { Food, Provenance } from "@/domain";

/**
 * 营养数据的纪律（用户明确要求：数据必须来自官方认可来源，禁止臆造）：
 *
 * - 所有数字来自 **USDA FoodData Central**，逐条标出 `fdcId` 与官方条目英文描述，
 *   `data.verified = true`，卡片右上角显示「USDA」徽标。
 * - 13 条取自 **SR Legacy**（USDA 历史实验室实测值，原 National Nutrient Database），
 *   由 `scripts/usda-csv.mjs` 从官方 CSV 数据集批量抽取，抽取结果见 `docs/usda-report.json`。
 * - 鸡胸肉 1 条取自 **Foundation** 记录 #2646170：SR Legacy 只有熟制鸡胸，
 *   而餐食模板按生重记克数，所以用 Foundation 的生重记录，并在卡片上标明来源。
 * - 数值单位统一为「每 100 g 可食部」。干重/熟重的口径差异写进 `fitForNote`，
 *   不靠改名糊过去。
 *
 * 若将来要换成中国食物成分表，替换本文件即可，页面与仓储不用动。
 */
const usda = (fdcId: number, description: string, dataType = "SR Legacy"): Provenance => ({
  verified: true,
  sourceRef: {
    label: `USDA FDC #${fdcId} · ${description}（${dataType}）`,
    url: `https://fdc.nal.usda.gov/food-details/${fdcId}/nutrients`,
  },
});

/**
 * fitFor 的判定准则（与 domain/nutrition.ts 的注释一致，改这里也要改那里）：
 *  - muscle-gain：每 100kcal 至少 9g 蛋白
 *  - fat-loss：能量密度 ≤120kcal/100g，或（蛋白密度 ≥8g/100kcal 且 ≤200kcal），
 *    或（纤维 ≥3g 且 ≤200kcal）
 *  - 都不满足 → 空数组。不要为了"每行都有标签"硬塞；
 *    例外必须写 fitForNote 说明口径，scripts/check-data.mjs 会复核。
 */
export const FOODS: readonly Food[] = [
  {
    id: "f-chicken-breast",
    slug: "chicken-breast",
    nameZh: "鸡胸肉（生）",
    nameEn: "Chicken Breast, Raw",
    category: "protein",
    servingLabel: "1 块约 150g（生重）",
    macrosPer100g: { kcal: 106, proteinG: 22.5, carbG: 0, fatG: 1.9, fiberG: 0 },
    tags: ["高蛋白", "低脂", "常见主食蛋白"],
    fitFor: ["muscle-gain", "fat-loss"],
    data: usda(2646170, "Chicken, breast, boneless, skinless, raw", "Foundation"),
  },
  {
    id: "f-whole-egg",
    slug: "whole-egg",
    nameZh: "鸡蛋",
    nameEn: "Whole Egg",
    category: "protein",
    servingLabel: "1 个约 50g（去壳）",
    macrosPer100g: { kcal: 143, proteinG: 12.6, carbG: 0.7, fatG: 9.5, fiberG: 0 },
    tags: ["高蛋白", "全营养", "早餐常备"],
    fitFor: ["fat-loss"],
    fitForNote:
      "官方值 12.6g 蛋白 / 143kcal，蛋白密度 8.8g 每 100kcal，差一点到增肌线（9）。蛋黄贡献了大部分脂肪，所以它算减脂友好、不算高密度蛋白源。",
    data: usda(171287, "Egg, whole, raw, fresh"),
  },
  {
    id: "f-beef-tenderloin",
    slug: "beef-tenderloin",
    nameZh: "牛里脊",
    nameEn: "Beef Tenderloin",
    category: "protein",
    servingLabel: "1 份约 120g（生重）",
    macrosPer100g: { kcal: 139, proteinG: 21.9, carbG: 0, fatG: 5.7, fiberG: 0 },
    tags: ["高蛋白", "瘦红肉", "含铁"],
    fitFor: ["muscle-gain", "fat-loss"],
    data: usda(
      171767,
      'Beef, loin, tenderloin steak, boneless, separable lean only, trimmed to 0" fat, all grades, raw',
    ),
  },
  {
    id: "f-salmon",
    slug: "salmon",
    nameZh: "三文鱼",
    nameEn: "Salmon",
    category: "protein",
    servingLabel: "1 份约 120g（生重）",
    macrosPer100g: { kcal: 208, proteinG: 20.4, carbG: 0, fatG: 13.4, fiberG: 0 },
    tags: ["高蛋白", "富含 Omega-3", "中高脂"],
    fitFor: ["muscle-gain"],
    fitForNote: "蛋白密度够增肌（9.8g 每 100kcal），但 208kcal/100g 超出减脂线的 200kcal，所以只标增肌。",
    data: usda(175167, "Fish, salmon, Atlantic, farmed, raw"),
  },
  {
    id: "f-greek-yogurt",
    slug: "greek-yogurt",
    nameZh: "无糖希腊酸奶",
    nameEn: "Greek Yogurt, Plain Nonfat",
    category: "dairy",
    servingLabel: "1 杯约 150g（无糖）",
    macrosPer100g: { kcal: 59, proteinG: 10.2, carbG: 3.6, fatG: 0.4, fiberG: 0 },
    tags: ["高蛋白", "低脂", "加餐友好"],
    fitFor: ["muscle-gain", "fat-loss"],
    data: usda(170894, "Yogurt, Greek, plain, nonfat (Includes foods for USDA's Food Distribution Program)"),
  },
  {
    id: "f-whole-milk",
    slug: "whole-milk",
    nameZh: "全脂牛奶",
    nameEn: "Whole Milk",
    category: "dairy",
    servingLabel: "1 杯约 240ml",
    macrosPer100g: { kcal: 61, proteinG: 3.2, carbG: 4.8, fatG: 3.3, fiberG: 0 },
    tags: ["液体热量", "含钙", "训练后可选"],
    fitFor: ["fat-loss"],
    data: usda(171265, "Milk, whole, 3.25% milkfat, with added vitamin D"),
  },
  {
    id: "f-cooked-rice",
    slug: "cooked-rice",
    nameZh: "米饭（熟）",
    nameEn: "Cooked White Rice",
    category: "carb",
    servingLabel: "1 碗约 200g（熟重）",
    macrosPer100g: { kcal: 130, proteinG: 2.7, carbG: 28.2, fatG: 0.3, fiberG: 0.4 },
    tags: ["主食", "易消化", "高 GI"],
    fitFor: [],
    fitForNote:
      "按每 100g 判：130kcal 超过减脂线 120，纤维 0.4g 也不够，蛋白密度 2.1g 更谈不上增肌 —— 两条线都不满足，如实标为中性。它当然可以是减脂期主食，但那是「配多少克」的问题，不是「这食物减脂」的问题。",
    data: usda(168878, "Rice, white, long-grain, regular, enriched, cooked"),
  },
  {
    id: "f-oats",
    slug: "oats",
    nameZh: "燕麦片（干）",
    nameEn: "Rolled Oats, Dry",
    category: "carb",
    servingLabel: "1 份约 60g（干重）",
    macrosPer100g: { kcal: 379, proteinG: 13.2, carbG: 67.7, fatG: 6.5, fiberG: 10.1 },
    tags: ["慢碳", "高纤维", "早餐常用"],
    fitFor: [],
    fitForNote:
      "379kcal 是干重口径。按每份（60g ≈ 227kcal、纤维 6g）看它是减脂期常见早餐，但按每 100g 看超过 200kcal 线。为了不让同一个标签在不同食物上代表不同口径，这里标中性；吃多少比吃什么更决定结果。",
    data: usda(173904, "Cereals, oats, regular and quick, not fortified, dry"),
  },
  {
    id: "f-sweet-potato",
    slug: "sweet-potato",
    nameZh: "红薯",
    nameEn: "Sweet Potato, Raw",
    category: "carb",
    servingLabel: "1 个约 200g（生重）",
    macrosPer100g: { kcal: 86, proteinG: 1.6, carbG: 20.1, fatG: 0.1, fiberG: 3 },
    tags: ["天然主食", "中纤维", "饱腹感强"],
    fitFor: ["fat-loss"],
    data: usda(168482, "Sweet potato, raw, unprepared (Includes foods for USDA's Food Distribution Program)"),
  },
  {
    id: "f-banana",
    slug: "banana",
    nameZh: "香蕉",
    nameEn: "Banana",
    category: "fruit",
    servingLabel: "1 根约 120g（去皮）",
    macrosPer100g: { kcal: 89, proteinG: 1.1, carbG: 22.8, fatG: 0.3, fiberG: 2.6 },
    tags: ["快碳", "练前常用", "含钾"],
    fitFor: ["fat-loss"],
    data: usda(173944, "Bananas, raw"),
  },
  {
    id: "f-broccoli",
    slug: "broccoli",
    nameZh: "西兰花",
    nameEn: "Broccoli",
    category: "vegetable",
    servingLabel: "1 份约 150g（生重）",
    macrosPer100g: { kcal: 34, proteinG: 2.8, carbG: 6.6, fatG: 0.4, fiberG: 2.6 },
    tags: ["低热量", "高纤维", "微量营养素"],
    fitFor: ["fat-loss"],
    data: usda(170379, "Broccoli, raw"),
  },
  {
    id: "f-avocado",
    slug: "avocado",
    nameZh: "牛油果",
    nameEn: "Avocado",
    category: "fat",
    servingLabel: "半个约 70g（可食部）",
    macrosPer100g: { kcal: 160, proteinG: 2, carbG: 8.5, fatG: 14.7, fiberG: 6.7 },
    tags: ["优质脂肪", "高纤维", "热量密度高"],
    fitFor: ["fat-loss"],
    fitForNote: "热量密度高（160kcal）但纤维 6.7g，走的是「纤维 ≥3g 且 ≤200kcal」那条线；半个约 112kcal。",
    data: usda(171705, "Avocados, raw, all commercial varieties"),
  },
  {
    id: "f-olive-oil",
    slug: "olive-oil",
    nameZh: "橄榄油",
    nameEn: "Olive Oil",
    category: "fat",
    servingLabel: "1 汤匙约 10g",
    macrosPer100g: { kcal: 884, proteinG: 0, carbG: 0, fatG: 100, fiberG: 0 },
    tags: ["纯脂肪", "单不饱和", "烹饪用油"],
    fitFor: [],
    data: usda(171413, "Oil, olive, salad or cooking"),
  },
  {
    id: "f-whey-protein",
    slug: "whey-protein",
    nameZh: "乳清蛋白粉",
    nameEn: "Whey Protein Powder",
    category: "supplement",
    servingLabel: "1 勺约 30g（干粉）",
    macrosPer100g: { kcal: 352, proteinG: 78.1, carbG: 6.3, fatG: 1.6, fiberG: 3.1 },
    tags: ["高蛋白", "补剂", "乳糖不耐慎用"],
    fitFor: ["muscle-gain"],
    fitForNote: "352kcal 是每 100g 干粉；一勺 30g 约 106kcal 却带 23g 蛋白，是密度最高的蛋白来源之一。",
    data: usda(173180, "Beverages, Protein powder whey based"),
  },
];
