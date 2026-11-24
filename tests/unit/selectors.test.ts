import { describe, expect, it } from "vitest";
import { listExercisesByPattern, listExercises } from "@/data/repositories/exercises";
import { listMuscles, listMusclesByRegion } from "@/data/repositories/muscles";
import { listFoods, listFoodsBySuitability, listFoodsByCategory } from "@/data/repositories/nutrition";
import { isDemoId, DEMO_ID_PREFIX } from "@/domain";
import type { MuscleGroupId, Region } from "@/domain";

const REGIONS: Region[] = ["head-neck", "upper-limb", "trunk", "lower-limb"];

describe("肌肉选择器", () => {
  it("按区域筛选，返回的每一条区域都对", async () => {
    const upper = await listMusclesByRegion("upper-limb");
    expect(upper.length).toBeGreaterThan(0);
    expect(upper.every((m) => m.region === "upper-limb")).toBe(true);
  });

  it("四个区域正好把全部肌肉切完，不重不漏（换数据也守得住的不变量）", async () => {
    const all = await listMuscles();
    const buckets = await Promise.all(REGIONS.map((r) => listMusclesByRegion(r)));
    const sum = buckets.reduce((n, list) => n + list.length, 0);
    expect(sum).toBe(all.length);
    const ids = new Set(buckets.flat().map((m) => m.id));
    expect(ids.size).toBe(all.length);
  });

  it("每个肌群 id 都是已定义的八个之一", async () => {
    const groups: MuscleGroupId[] = ["chest", "back", "shoulder", "arm", "abdomen", "glute", "thigh", "calf"];
    const all = await listMuscles();
    expect(all.every((m) => groups.includes(m.group))).toBe(true);
  });
});

describe("动作选择器", () => {
  it("按运动模式筛选，返回的每一条模式都对", async () => {
    const push = await listExercisesByPattern("push");
    expect(push.length).toBeGreaterThan(0);
    expect(push.every((e) => e.pattern === "push")).toBe(true);
  });

  it("六种模式加总等于全部动作（分区不重不漏）", async () => {
    const all = await listExercises();
    const patterns = ["push", "pull", "squat", "hinge", "carry", "rotate"] as const;
    const buckets = await Promise.all(patterns.map((p) => listExercisesByPattern(p)));
    expect(buckets.reduce((n, list) => n + list.length, 0)).toBe(all.length);
  });
});

describe("食物选择器", () => {
  it("中性食材 = fitFor 为空数组（不是「没标注」）", async () => {
    const neutral = await listFoodsBySuitability("neutral");
    expect(neutral.every((f) => f.fitFor.length === 0)).toBe(true);
  });

  it("增肌 / 减脂两个筛选的并集覆盖所有带 fitFor 的食物", async () => {
    const all = await listFoods();
    const gain = await listFoodsBySuitability("muscle-gain");
    const loss = await listFoodsBySuitability("fat-loss");
    const tagged = new Set([...gain, ...loss].map((f) => f.id));
    const expected = new Set(all.filter((f) => f.fitFor.length > 0).map((f) => f.id));
    expect([...tagged].sort()).toEqual([...expected].sort());
  });

  it("按类别筛选，返回的每一条类别都对", async () => {
    const protein = await listFoodsByCategory("protein");
    expect(protein.length).toBeGreaterThan(0);
    expect(protein.every((f) => f.category === "protein")).toBe(true);
  });
});

describe("isDemoId：哪些记录算示例", () => {
  it("只认 demo- 前缀", () => {
    expect(isDemoId(`${DEMO_ID_PREFIX}abc`)).toBe(true);
    expect(isDemoId("w-1750000000000")).toBe(false);
    expect(isDemoId("")).toBe(false);
  });
});
