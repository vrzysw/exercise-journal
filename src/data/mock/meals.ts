import type { MealTemplate } from "@/domain";

/**
 * 餐食组合只存 foodId + grams，不复制营养素。
 * 想算总热量就走 selector 现算——复制字段是后端化之后第一个会被骂的设计。
 *
 * targetKcal 的定位（第 5 步定的规矩）：它是**设计意图**，不是计算结果。
 * 现在的值已按 USDA 真值加总后取整对齐，所以页面上显示"与目标一致"；
 * 一旦哪天营养数据被修正，卡片上的"实算比目标多/少 X kcal"会立刻把它暴露出来。
 * ——— 这就是这个字段唯一的用途：当漂移探测器，不要偷偷改它去凑数。
 */
export const MEAL_TEMPLATES: readonly MealTemplate[] = [
  {
    id: "mt-training-breakfast",
    slug: "training-breakfast",
    nameZh: "训练日早餐",
    slots: ["breakfast"],
    items: [
      { foodId: "f-oats", grams: 60 },
      { foodId: "f-whole-egg", grams: 100 },
      { foodId: "f-whole-milk", grams: 200 },
    ],
    targetKcal: 492,
    note: "慢碳 + 全价蛋白，训练前 1.5 小时吃完，避免胃部负担。",
  },
  {
    id: "mt-high-protein-lunch",
    slug: "high-protein-lunch",
    nameZh: "高蛋白午餐",
    slots: ["lunch"],
    items: [
      { foodId: "f-cooked-rice", grams: 200 },
      { foodId: "f-chicken-breast", grams: 150 },
      { foodId: "f-broccoli", grams: 150 },
      { foodId: "f-olive-oil", grams: 5 },
    ],
    targetKcal: 514,
    note: "蛋白约 43g，碳水来自米饭，用油量单独计量——这是最容易被忽略的热量来源。",
  },
  {
    id: "mt-pre-workout-snack",
    slug: "pre-workout-snack",
    nameZh: "练前加餐",
    slots: ["pre-workout", "snack"],
    items: [
      { foodId: "f-banana", grams: 120 },
      { foodId: "f-whey-protein", grams: 30 },
    ],
    targetKcal: 213,
    note: "快碳 + 快速吸收蛋白，训练前 30–60 分钟，主要目的是不让训练半途掉力。",
  },
  {
    id: "mt-post-workout-meal",
    slug: "post-workout-meal",
    nameZh: "练后正餐",
    slots: ["post-workout", "dinner"],
    items: [
      { foodId: "f-cooked-rice", grams: 150 },
      { foodId: "f-beef-tenderloin", grams: 120 },
      { foodId: "f-avocado", grams: 50 },
    ],
    targetKcal: 442,
    note: "补糖原 + 补蛋白，脂肪比例低于日常餐，消化更快。",
  },
];
