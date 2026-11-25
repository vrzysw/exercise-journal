import type {
  Food,
  FoodCategory,
  FoodSuitability,
  MacroPer100g,
  MealItem,
  MealSlot,
  MealTemplate,
} from "@/domain";
import { FOODS, MEAL_TEMPLATES } from "../mock";

const foodById = new Map(FOODS.map((f) => [f.id, f]));
const foodBySlug = new Map(FOODS.map((f) => [f.slug, f]));
const mealById = new Map(MEAL_TEMPLATES.map((m) => [m.id, m]));
const mealBySlug = new Map(MEAL_TEMPLATES.map((m) => [m.slug, m]));

export async function listFoods(): Promise<readonly Food[]> {
  return FOODS;
}

export async function getFoodById(id: string): Promise<Food | null> {
  return foodById.get(id) ?? null;
}

export async function getFoodBySlug(slug: string): Promise<Food | null> {
  return foodBySlug.get(slug) ?? null;
}

/** 整张 id → 食物 索引：日志里只存 foodId，渲染时要一次查全 */
export async function getFoodIndex(): Promise<ReadonlyMap<string, Food>> {
  return foodById;
}

export async function listFoodsByCategory(
  category: FoodCategory,
): Promise<readonly Food[]> {
  return FOODS.filter((f) => f.category === category);
}

/**
 * 按"增肌 / 减脂"适用性筛。
 * "neutral" 是**页面的表达能力，不是数据里的值**：fitFor 为空数组即中性食材
 * （典型例子：橄榄油——纯脂肪，标减脂是误导，标增肌也没依据）。
 * 之所以不在类型里加 "neutral": 那会让"没标注"和"明确中性"混成一个值。
 */
export async function listFoodsBySuitability(
  suitability: FoodSuitability | "neutral",
): Promise<readonly Food[]> {
  if (suitability === "neutral") return FOODS.filter((f) => f.fitFor.length === 0);
  return FOODS.filter((f) => f.fitFor.includes(suitability));
}

export async function listMealTemplates(): Promise<readonly MealTemplate[]> {
  return MEAL_TEMPLATES;
}

export async function getMealTemplateBySlug(slug: string): Promise<MealTemplate | null> {
  return mealBySlug.get(slug) ?? null;
}

export async function listMealTemplatesBySlot(slot: MealSlot): Promise<readonly MealTemplate[]> {
  return MEAL_TEMPLATES.filter((m) => m.slots.includes(slot));
}

/** 餐食组合展开：返回每一项的食物实体 + 克数，供页面渲染 */
export interface ResolvedMealItem {
  food: Food;
  grams: number;
  /** 该项按克数折算后的营养素 */
  macros: MacroPer100g;
}

export async function resolveMealItems(
  meal: MealTemplate,
): Promise<readonly ResolvedMealItem[]> {
  return meal.items
    .map((item: MealItem) => {
      const food = foodById.get(item.foodId);
      if (!food) return null;
      return { food, grams: item.grams, macros: scaleMacros(food.macrosPer100g, item.grams) };
    })
    .filter((v): v is ResolvedMealItem => v !== null);
}

/** 按克数折算营养素。纯函数，放这里是因为它需要 MacroPer100g 的类型语义 */
export function scaleMacros(per100g: MacroPer100g, grams: number): MacroPer100g {
  const k = grams / 100;
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    kcal: Math.round(per100g.kcal * k),
    proteinG: round(per100g.proteinG * k),
    carbG: round(per100g.carbG * k),
    fatG: round(per100g.fatG * k),
    fiberG: per100g.fiberG == null ? null : round(per100g.fiberG * k),
  };
}

export async function sumMacros(items: readonly { macros: MacroPer100g }[]): Promise<MacroPer100g> {
  const total = items.reduce<MacroPer100g>(
    (acc, it) => ({
      kcal: acc.kcal + it.macros.kcal,
      proteinG: acc.proteinG + it.macros.proteinG,
      carbG: acc.carbG + it.macros.carbG,
      fatG: acc.fatG + it.macros.fatG,
      fiberG: (acc.fiberG ?? 0) + (it.macros.fiberG ?? 0),
    }),
    { kcal: 0, proteinG: 0, carbG: 0, fatG: 0, fiberG: 0 },
  );
  const round = (n: number) => Math.round(n * 10) / 10;
  // 纤维缺失按 0 计入（合计是"已知项之和"，不是一个营养学断言）；
  // 但四舍五入必须包含 fiberG——浮点累加会吐出 7.6000000000000005 这种数。
  return {
    kcal: Math.round(total.kcal),
    proteinG: round(total.proteinG),
    carbG: round(total.carbG),
    fatG: round(total.fatG),
    fiberG: round(total.fiberG ?? 0),
  };
}

export async function getMealTemplateById(id: string): Promise<MealTemplate | null> {
  return mealById.get(id) ?? null;
}
