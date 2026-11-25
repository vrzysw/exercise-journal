import { describe, expect, it } from "vitest";
import type { Food, MacroPer100g } from "@/domain";
import { listFoods } from "@/data/repositories/nutrition";

/** 与 src/domain/nutrition.ts 的注释、scripts/check-data.mjs 的验算保持同一套准则 */
function expectedFitFor(m: MacroPer100g): string[] {
  if (m.kcal <= 0) return [];
  const density = (m.proteinG / m.kcal) * 100;
  const fiber = m.fiberG ?? 0;
  const out: string[] = [];
  if (density >= 9) out.push("muscle-gain");
  if (m.kcal <= 120 || (density >= 8 && m.kcal <= 200) || (fiber >= 3 && m.kcal <= 200)) {
    out.push("fat-loss");
  }
  return out;
}

describe("食物库：M1-4 的 USDA 可追溯与数字自洽", () => {
  it("至少 200 条，且 id / slug 不重复", async () => {
    const foods = await listFoods();
    expect(foods.length).toBeGreaterThanOrEqual(200);
    expect(new Set(foods.map((f) => f.id)).size).toBe(foods.length);
    expect(new Set(foods.map((f) => f.slug)).size).toBe(foods.length);
  });

  it("每一条都能点回 USDA FDC 官方条目（不允许出现没有出处的数字）", async () => {
    const foods = await listFoods();
    const bad = foods.filter(
      (f) =>
        !f.data.verified ||
        !f.data.sourceRef?.url?.includes("fdc.nal.usda.gov/food-details/") ||
        !f.data.sourceRef?.label.includes("USDA FDC #"),
    );
    expect(bad.map((f) => f.id)).toEqual([]);
  });

  it("营养数字是能用的：kcal 为正、其余不为负、中文名与份量说明都不为空", async () => {
    const foods = await listFoods();
    const bad = foods.filter(
      (f) =>
        f.macrosPer100g.kcal <= 0 ||
        f.macrosPer100g.proteinG < 0 ||
        f.macrosPer100g.carbG < 0 ||
        f.macrosPer100g.fatG < 0 ||
        (f.macrosPer100g.fiberG ?? 0) < 0 ||
        !f.nameZh.trim() ||
        !f.servingLabel.trim(),
    );
    expect(bad.map((f) => f.id)).toEqual([]);
  });

  it("fitFor 与写死的准则一致（有 fitForNote 的例外条目跳过——说明它为什么偏离）", async () => {
    const foods = await listFoods();
    const drift = foods
      .filter((f) => !f.fitForNote)
      .filter((f) => {
        const expected = expectedFitFor(f.macrosPer100g);
        const actual = [...f.fitFor].sort();
        return JSON.stringify(actual) !== JSON.stringify([...expected].sort());
      })
      .map((f) => `${f.id}: 写的是 [${f.fitFor.join(",")}]，按数字应是 [${expectedFitFor(f.macrosPer100g).join(",")}]`);
    expect(drift).toEqual([]);
  });

  it("七个食物主类都有条目（营养页的分类筛选不能有空格子）", async () => {
    const foods = await listFoods();
    const cats = new Set(foods.map((f) => f.category));
    for (const cat of ["protein", "carb", "fat", "vegetable", "fruit", "dairy", "supplement"]) {
      expect(cats.has(cat as Food["category"]), `缺少分类 ${cat}`).toBe(true);
    }
  });

  it("没有完全重复的 FDC 条目（同一个 fdcId 只该出现在一条食物上）", async () => {
    const foods = await listFoods();
    const seen = new Map<string, string[]>();
    for (const f of foods) {
      const fdc = /USDA FDC #(\d+)/.exec(f.data.sourceRef?.label ?? "")?.[1];
      if (!fdc) continue;
      seen.set(fdc, [...(seen.get(fdc) ?? []), f.id]);
    }
    const shared = [...seen.entries()].filter(([, ids]) => ids.length > 1).map(([fdc, ids]) => `#${fdc}: ${ids.join(", ")}`);
    expect(shared).toEqual([]);
  });

  it("生重 / 熟重口径写在名字里（USDA 说 cooked/dry 的条目，中文名必须带处理法）", async () => {
    // 规矩见 docs/06-nutrition.md §8.7：我们不改 USDA 的称量口径，但必须把「熟 / 干」写出来，
    // 否则用户会按生重去称熟饭，热量直接差两三倍。
    const foods = await listFoods();
    const cookedish = /cooked|dry\b|dry,|ready-to-eat|boiled/i;
    const bad = foods
      .filter((f) => cookedish.test(f.data.sourceRef?.label ?? ""))
      .filter((f) => !/熟|煮|干|烤|炒|即食/.test(f.nameZh))
      .map((f) => `${f.id}（${f.nameZh}）的 USDA 条目是熟制/干制的：${f.data.sourceRef?.label}`);
    expect(bad).toEqual([]);
  });
});
