import { describe, expect, it } from "vitest";
import { scaleMacros, sumMacros } from "@/data/repositories/nutrition";
import type { MacroPer100g } from "@/domain";

/** 一份好算的基准值：每 100 g 含 120 kcal / 10 P / 20 C / 5 F / 2 纤维 */
const PER_100: MacroPer100g = {
  kcal: 120,
  proteinG: 10,
  carbG: 20,
  fatG: 5,
  fiberG: 2,
};

describe("scaleMacros：按克数折算", () => {
  it("折半时每一项都按比例缩，热量取整、宏量保留一位小数", () => {
    const m = scaleMacros(PER_100, 50);
    expect(m.kcal).toBe(60);
    expect(m.proteinG).toBe(5);
    expect(m.carbG).toBe(10);
    expect(m.fatG).toBe(2.5);
    expect(m.fiberG).toBe(1);
  });

  it("100 g 原样返回", () => {
    expect(scaleMacros(PER_100, 100)).toEqual(PER_100);
  });

  it("0 g 全部归零，不会出现 NaN", () => {
    const m = scaleMacros(PER_100, 0);
    expect(m).toEqual({ kcal: 0, proteinG: 0, carbG: 0, fatG: 0, fiberG: 0 });
    expect(Number.isNaN(m.kcal)).toBe(false);
  });

  it("纤维缺失时保持 null，不能被算成 0", () => {
    const m = scaleMacros({ ...PER_100, fiberG: null }, 100);
    expect(m.fiberG).toBeNull();
    expect(m.proteinG).toBe(10);
  });
});

describe("sumMacros：多项合计", () => {
  const items = [
    { macros: { kcal: 100, proteinG: 10, carbG: 20, fatG: 2, fiberG: 1 } },
    { macros: { kcal: 50, proteinG: 4, carbG: 6, fatG: 3, fiberG: null } },
  ];

  it("四项宏量都要加进去——脂肪漏加就是错的", () => {
    return sumMacros(items).then((t) => {
      expect(t.kcal).toBe(150);
      expect(t.proteinG).toBe(14);
      expect(t.carbG).toBe(26);
      // 2 + 3：如果哪天有人把 fatG 从累加里删掉，这里必须是 5 而不是 0/2
      expect(t.fatG).toBe(5);
    });
  });

  it("纤维按「有就算、null 当 0」处理", async () => {
    const t = await sumMacros(items);
    expect(t.fiberG).toBe(1);
  });

  it("空列表合计为全零", async () => {
    const t = await sumMacros([]);
    expect(t).toEqual({ kcal: 0, proteinG: 0, carbG: 0, fatG: 0, fiberG: 0 });
  });

  it("合计结果保留一位小数，不吐 0.30000000000000004", async () => {
    const t = await sumMacros([
      { macros: { kcal: 10, proteinG: 0.15, carbG: 0.15, fatG: 0.15, fiberG: 1.5 } },
      { macros: { kcal: 20, proteinG: 0.15, carbG: 0.15, fatG: 0.15, fiberG: 1.5 } },
    ]);
    // 0.15 + 0.15 在 IEEE754 里是 0.30000000000000004，合计后必须被收成 0.3
    expect(t.proteinG).toBe(0.3);
    expect(t.carbG).toBe(0.3);
    expect(t.fatG).toBe(0.3);
    expect(t.fiberG).toBe(3);
  });
});
