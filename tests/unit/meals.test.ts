import { describe, expect, it } from "vitest";
import type { MealSlot } from "@/domain";
import {
  listFoods,
  listMealTemplates,
  resolveMealItems,
  sumMacros,
} from "@/data/repositories/nutrition";

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack", "pre-workout", "post-workout"];
const TIERS = ["减脂", "维持", "增肌", "耐力"];

describe("餐食模板：M1-4 从 4 条扩到 20 条", () => {
  it("共 20 条，id / slug 不重复", async () => {
    const meals = await listMealTemplates();
    expect(meals).toHaveLength(20);
    expect(new Set(meals.map((m) => m.id)).size).toBe(meals.length);
    expect(new Set(meals.map((m) => m.slug)).size).toBe(meals.length);
  });

  it("四档目标各 5 条，且每条都挂着至少一个合法餐位", async () => {
    const meals = await listMealTemplates();
    for (const tier of TIERS) {
      const count = meals.filter((m) => m.nameZh.startsWith(tier)).length;
      expect(count, `${tier} 只有 ${count} 条`).toBe(5);
    }
    for (const meal of meals) {
      expect(meal.slots.length, `${meal.id} 没有餐位`).toBeGreaterThan(0);
      for (const slot of meal.slots) {
        expect(SLOTS.includes(slot), `${meal.id} 有不存在的餐位 ${slot}`).toBe(true);
      }
    }
  });

  it("五个常用餐位各至少 4 条可选（不让某个餐位空着）", async () => {
    const meals = await listMealTemplates();
    for (const slot of ["breakfast", "lunch", "dinner", "pre-workout", "post-workout"] as MealSlot[]) {
      const count = meals.filter((m) => m.slots.includes(slot)).length;
      expect(count, `${slot} 只有 ${count} 条`).toBeGreaterThanOrEqual(4);
    }
  });

  it("每一项都指向真实存在的食物，且克数为正", async () => {
    const [meals, foods] = await Promise.all([listMealTemplates(), listFoods()]);
    const foodIds = new Set(foods.map((f) => f.id));
    for (const meal of meals) {
      expect(meal.items.length, `${meal.id} 是空壳`).toBeGreaterThan(0);
      for (const item of meal.items) {
        expect(foodIds.has(item.foodId), `${meal.id} 引用了不存在的食物 ${item.foodId}`).toBe(true);
        expect(item.grams, `${meal.id} 的 ${item.foodId} 克数不合法`).toBeGreaterThan(0);
      }
    }
  });

  it("targetKcal 必须等于按 USDA 真值实算出来的总热量（它只是漂移探测器）", async () => {
    const meals = await listMealTemplates();
    const drifted: string[] = [];
    for (const meal of meals) {
      const items = await resolveMealItems(meal);
      const totals = await sumMacros(items);
      if (meal.targetKcal === null) continue;
      if (totals.kcal !== meal.targetKcal) {
        drifted.push(`${meal.id}: 目标 ${meal.targetKcal}kcal，实算 ${totals.kcal}kcal`);
      }
    }
    expect(drifted).toEqual([]);
  });

  it("每条都有不少于 15 字的备注（说明为什么这么配，而不是只给数字）", async () => {
    const meals = await listMealTemplates();
    const thin = meals.filter((m) => m.note.trim().length < 15).map((m) => m.id);
    expect(thin).toEqual([]);
  });
});
