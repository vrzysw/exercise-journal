import type { Id, Provenance, Slug } from "./common";

/**
 * 餐次：一天中的进食时点。
 * 把 pre/post-workout 单列，因为训练前后加餐是一等公民，不是"零食"。
 */
export type MealSlot =
  | "breakfast"
  | "lunch"
  | "dinner"
  | "snack"
  | "pre-workout"
  | "post-workout";

/** 食物主类：决定餐食搭配时的取舍，不是营养学分类 */
export type FoodCategory =
  | "protein"
  | "carb"
  | "fat"
  | "vegetable"
  | "fruit"
  | "dairy"
  | "supplement";

export type FoodId = Id;
export type MealTemplateId = Id;

/**
 * 食物「适用场景」——不是营养学分类，是"拿它来完成哪类目标更划算"。
 *
 * 为什么需要它（用户明确要求：按是否适合增肌/减脂来记录）：
 * 只给每 100g 的 kcal 和蛋白克数，用户还得自己在脑子里算"这算高蛋白还是高热量"。
 * 直接标出适用场景，是把这一步判断固化下来。
 *
 * 但它**不是绝对的**：一节黄油也能塞进减脂期的热量缺口里，只是效率低。
 * 判定准则（写死在这里，避免每添加一条食物都要重新讨论；`scripts/check-data.mjs`
 * 用同一条准则反向验算，两边必须一致）：
 *  - muscle-gain（增肌）：蛋白密度 ≥ 9g 蛋白 / 100kcal —— 在有限热量里堆够蛋白。
 *  - fat-loss（减脂）：满足其一即可 ——
 *      ① kcal ≤ 120/100g（能量密度低）；② 蛋白密度 ≥ 8 且 kcal ≤ 200（高蛋白低热量）；
 *      ③ 纤维 ≥ 3g 且 kcal ≤ 200（高纤维填肚子）。
 *  - 两者可同时成立（鸡胸、希腊酸奶、蛋白粉），也可以都不成立（橄榄油：纯脂肪，
 *    一汤匙就顶掉一餐热量预算，标"适合减脂"是误导）。
 *  - 空数组是合法结果，页面必须显示"中性食材"而不是隐藏这一行。
 *  - 按每 100g 判定会被"干重 / 熟重"坑到：干燕麦 389kcal/100g 看着吓人，
 *    但一份 60g 只有约 233kcal。这类条目用 fitForNote 写明为什么仍然算适用。
 *  - 数字一律来自 USDA FoodData Central（见每条 Food.data.sourceRef），不手填。
 */
export type FoodSuitability = "muscle-gain" | "fat-loss";

export const FOOD_SUITABILITY_LABELS: Record<FoodSuitability, string> = {
  "muscle-gain": "增肌",
  "fat-loss": "减脂",
};

export const FOOD_SUITABILITY_NOTE: Record<FoodSuitability, string> = {
  "muscle-gain": "蛋白密度高：有限热量里能堆出够用的蛋白质",
  "fat-loss": "能量密度低：体积大、能填饱，热量不至于爆",
};

/** 宏量营养素（每 100g 可食部） */
export interface MacroPer100g {
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  /** 膳食纤维，可缺省 */
  fiberG?: number | null;
}

export interface Food {
  id: FoodId;
  slug: Slug;
  nameZh: string;
  nameEn: string | null;
  category: FoodCategory;
  /** 常用计量单位，如"1 个约 50g"；一期只存文字，不做换算 */
  servingLabel: string;
  macrosPer100g: MacroPer100g;
  /** 标签：高蛋白 / 低脂 / 慢碳 等，用于概览页筛选取舍 */
  tags: string[];
  /**
   * 适用场景：增肌 / 减脂（可同时、可都不适用）。
   * 判定准则见 FoodSuitability 的注释——这是"记录下来的判断"，不是营养计算的结果。
   */
  fitFor: FoodSuitability[];
  /**
   * 为什么这条适用性判断与每 100g 数字不完全一致（干重 / 熟重、含水率）。
   * 只有例外才写；不用它去解释常规条目。
   */
  fitForNote?: string;
  /**
   * 营养数据的出处与可信度。
   * 原型期全部标 verified=false + "示例值"，明确它不是营养数据库。
   */
  data: Provenance;
}

/**
 * 按营养素反查的条件（「蛋白 ≥ 20g/100g」「热量 ≤ 150kcal/100g」这类问题）。
 *
 * 口径一律是**每 100g**，和食物卡片上显示的数字同一口径——否则会出现
 * 「按份算」和「按 100g 算」两套标准互相打架的问题。
 * 缺省（undefined / null）表示不加这个条件；`0` 是有效条件（等价于不过滤）。
 */
export interface MacroFilter {
  /** 蛋白 ≥ N 克 / 100g */
  minProteinPer100g?: number | null;
  /** 热量 ≤ N kcal / 100g */
  maxKcalPer100g?: number | null;
}

/**
 * 单条食物是否满足反查条件。
 * 纯函数：不排序、不抛错；数字缺失或 NaN 视为「不满足」而不是「放行」——
 * 放行会让「蛋白 ≥ 20」的结果里混进没有蛋白数据的条目，比漏掉更误导。
 */
export function matchesMacroFilter(food: Food, filter: MacroFilter): boolean {
  const minProtein = filter.minProteinPer100g;
  const maxKcal = filter.maxKcalPer100g;
  if (minProtein != null && !(food.macrosPer100g.proteinG >= minProtein)) return false;
  if (maxKcal != null && !(food.macrosPer100g.kcal <= maxKcal)) return false;
  return true;
}

/** 餐食组合中的一项：只存 foodId + 克数，不复制食物字段 */export interface MealItem {
  foodId: FoodId;
  grams: number;
}

export interface MealTemplate {
  id: MealTemplateId;
  slug: Slug;
  nameZh: string;
  /** 一个模板可覆盖多个餐次（如"练前练后通用"） */
  slots: MealSlot[];
  items: MealItem[];
  /** 目标热量，是"设计意图"，不是营养计算结果 */
  targetKcal: number | null;
  /** 说明：为什么这么配，比数字更有用 */
  note: string;
}

export const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: "早餐",
  lunch: "午餐",
  dinner: "晚餐",
  snack: "加餐",
  "pre-workout": "练前",
  "post-workout": "练后",
};

export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  protein: "蛋白质",
  carb: "碳水",
  fat: "脂肪",
  vegetable: "蔬菜",
  fruit: "水果",
  dairy: "乳制品",
  supplement: "补剂",
};
