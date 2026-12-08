import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  listEquipment,
  listExercises,
  listFoods,
  listMealTemplates,
  listMuscles,
} from "@/data/repositories";
import { HOME_STATS } from "@/lib/home-stats";

/**
 * 首页文案的"会不会过期"检测。
 *
 * 由来：首页曾经挂着「这一版只立结构」「0 真实后端」这类过期说法。
 * 现在首页只留一句导语 + 四个数字，所以这里的职责也收窄成两件事：
 * ① 统计数字跟 repository 的真实条数对账；
 * ② 那些被删掉的「能做什么/不能做什么/为什么这样搭」不许悄悄长回来。
 */

const HOME_SRC = readFileSync("src/app/page.tsx", "utf8");
const DISCLAIMER_SRC = readFileSync("src/app/disclaimer/page.tsx", "utf8");

describe("首页：统计数字与真实数据对账", () => {
  it("四个模块", () => {
    expect(HOME_STATS[0][0]).toBe("4");
  });

  it("「知识条目」= 肌肉 + 器械 + 动作 + 食物 + 餐食 的真实条数之和", async () => {
    const [muscles, equipment, exercises, foods, meals] = await Promise.all([
      listMuscles(),
      listEquipment(),
      listExercises(),
      listFoods(),
      listMealTemplates(),
    ]);
    const total = muscles.length + equipment.length + exercises.length + foods.length + meals.length;
    expect(
      Number(HOME_STATS[1][0]),
      `首页写的是 ${HOME_STATS[1][0]}，实际是 ${total}（肌肉 ${muscles.length} / 器械 ${equipment.length} / 动作 ${exercises.length} / 食物 ${foods.length} / 餐食 ${meals.length}）`,
    ).toBe(total);
  });

  it("「知识条目」的标签必须交代口径：它把动作与餐食也算进去了", () => {
    const label = HOME_STATS[1][1];
    expect(label, `标签是「${label}」，没写清 440 里含动作与餐食`).toContain("动作");
    expect(label, `标签是「${label}」，没写清 440 里含动作与餐食`).toContain("餐食");
  });

  it("统计栏里要有 3D 的一格，且不是占位符", () => {
    expect(HOME_STATS.some(([, label]) => label.includes("3D"))).toBe(true);
    // 2026-12-08 起不再把「1.2 MB」这种实现细节摆上首页
    expect(HOME_STATS).toHaveLength(3);
  });
});

describe("免责声明：范围与版本里的数字同样要对账", () => {
  it("「肌肉 60 / 器械 40 / 动作 120 / 食物 200 / 餐食 20」必须是真实条数", async () => {
    const [muscles, equipment, exercises, foods, meals] = await Promise.all([
      listMuscles(),
      listEquipment(),
      listExercises(),
      listFoods(),
      listMealTemplates(),
    ]);
    const shape = `肌肉 ${muscles.length} / 器械 ${equipment.length} / 动作 ${exercises.length} / 食物 ${foods.length} / 餐食 ${meals.length}`;
    expect(
      DISCLAIMER_SRC.includes(shape),
      `src/app/disclaimer/page.tsx 的「范围与版本」里没写「${shape}」——数字涨了但声明没跟着改`,
    ).toBe(true);
  });

  it("三种出处写全：USDA / 教材 / 编辑内容（别再把三种说成两种）", () => {
    expect(DISCLAIMER_SRC).toContain("三种出处");
    expect(DISCLAIMER_SRC).not.toContain("两种出处");
    expect(DISCLAIMER_SRC).toContain("USDA FoodData Central");
    expect(DISCLAIMER_SRC).toContain("编辑内容");
  });
});

describe("首页：过期文案与被删掉的栏目不许回来", () => {
  const STALE = [
    "只立结构", // 阶段一的口径
    "不追功能", // 同上
    "规划路由", // ROUTE_COUNT 时代
    "真实后端", // 现在根本没有后端
    "内容在后续步骤逐块填入", // 内容已经填完第一轮了
    "本阶段做什么", // 阶段一的三栏标题
    "本阶段不做什么",
    "现在能做什么", // 2026-12 起首页不再铺开能力清单
    "现在还不能做什么",
    "为什么这样搭",
  ];

  for (const phrase of STALE) {
    it(`首页里不该再出现「${phrase}」`, () => {
      expect(HOME_SRC.includes(phrase), `src/app/page.tsx 里还有过期或已删说法「${phrase}」`).toBe(false);
    });
  }

  it("导语只留一句（首页不写「为什么这样搭」这类元说明）", () => {
    const paragraphs = HOME_SRC.match(/<p[^>]*className="mt-6 max-w-xl[^"]*"[^>]*>([\s\S]*?)<\/p>/g) ?? [];
    expect(paragraphs.length).toBe(1);
    expect(paragraphs[0]?.length ?? Number.POSITIVE_INFINITY).toBeLessThan(220);
  });
});
