import { describe, expect, it } from "vitest";

import { matchesMacroFilter, type Food, type MacroFilter } from "@/domain";

/**
 * 营养素反查（M-食物反查）的纯函数。
 * 这里只测「判定」，不测页面：与卡片同口径（每 100g）、缺条件不加、NaN 不放行。
 */

const food = (proteinG: number, kcal: number): Food => ({
  id: "f-test",
  slug: "f-test",
  nameZh: "测试食物",
  nameEn: null,
  category: "protein",
  servingLabel: "100g",
  macrosPer100g: { kcal, proteinG, carbG: 0, fatG: 0, fiberG: 0 },
  tags: [],
  fitFor: [],
  data: { verified: true, sourceRef: { label: "测试" } },
});

const cases: [string, Food, MacroFilter, boolean][] = [
  ["没有条件就全放行", food(1, 900), {}, true],
  ["蛋白刚好等于门槛算通过", food(20, 100), { minProteinPer100g: 20 }, true],
  ["蛋白差一点不通过", food(19.9, 100), { minProteinPer100g: 20 }, false],
  ["热量刚好等于上限算通过", food(10, 150), { maxKcalPer100g: 150 }, true],
  ["热量超一点不通过", food(10, 150.1), { maxKcalPer100g: 150 }, false],
  ["两个条件同时满足才通过（且）", food(30, 120), { minProteinPer100g: 25, maxKcalPer100g: 200 }, true],
  ["蛋白够但热量超，不通过", food(30, 300), { minProteinPer100g: 25, maxKcalPer100g: 200 }, false],
  ["热量够但蛋白不足，不通过", food(5, 100), { minProteinPer100g: 25, maxKcalPer100g: 200 }, false],
  ["null 等同于没填", food(5, 900), { minProteinPer100g: null, maxKcalPer100g: null }, true],
  ["0 是有效条件（等价于不过滤蛋白）", food(0, 100), { minProteinPer100g: 0 }, true],
  ["NaN 不放行（不满足而不是放行）", food(5, 100), { minProteinPer100g: Number.NaN }, false],
  ["空对象不改变原数组引用语义：纯函数不写回", food(5, 100), {}, true],
];

describe("matchesMacroFilter：按每 100g 反查", () => {
  for (const [name, sample, filter, expected] of cases) {
    it(name, () => {
      expect(matchesMacroFilter(sample, filter)).toBe(expected);
    });
  }

  it("不改动传进来的对象", () => {
    const target = food(30, 120);
    const before = JSON.stringify(target);
    matchesMacroFilter(target, { minProteinPer100g: 25 });
    expect(JSON.stringify(target)).toBe(before);
  });
});
