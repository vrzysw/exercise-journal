import { describe, expect, it } from "vitest";
import { EQUIPMENT_FORM_LABELS, RESISTANCE_TYPE_LABELS } from "@/domain";
import { listEquipment, listExercises } from "@/data/repositories";

/**
 * 器械库的结构性不变量（M1-3）。
 * 不写死条数，只锁“内容不被悄悄改坏”的那几条。
 */
describe("器械库", () => {
  it("至少 40 台，id 与 slug 都不重复", async () => {
    const all = await listEquipment();
    expect(all.length).toBeGreaterThanOrEqual(40);
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
    expect(new Set(all.map((e) => e.slug)).size).toBe(all.length);
  });

  it("每台器械都至少被一个动作用到（没有摆设）", async () => {
    const [all, exercises] = await Promise.all([listEquipment(), listExercises()]);
    const used = new Set(exercises.flatMap((x) => x.equipmentIds));
    const orphans = all.filter((e) => !used.has(e.id)).map((e) => e.id);
    expect(orphans).toEqual([]);
  });

  it("调节步骤 ≥2 条、安全注意 ≥1 条", async () => {
    const all = await listEquipment();
    expect(all.filter((e) => e.setup.length < 2).map((e) => e.id)).toEqual([]);
    expect(all.filter((e) => e.safetyNotes.length < 1).map((e) => e.id)).toEqual([]);
  });

  it("用法一律标「编辑内容」，不假装权威", async () => {
    const all = await listEquipment();
    expect(all.filter((e) => e.usage.verified).map((e) => e.id)).toEqual([]);
    expect(all.filter((e) => !e.usage.note?.trim()).map((e) => e.id)).toEqual([]);
  });

  it("替代器械与目标肌群的引用都指向真实条目", async () => {
    const all = await listEquipment();
    const ids = new Set(all.map((e) => e.id));
    const badAlt = all
      .filter((e) => e.alternativeIds.some((id) => !ids.has(id)))
      .map((e) => e.id);
    expect(badAlt).toEqual([]);

    const { listMuscles } = await import("@/data/repositories");
    const muscleIds = new Set((await listMuscles()).map((m) => m.id));
    const badMuscle = all
      .filter((e) => e.targetMuscleIds.some((id) => !muscleIds.has(id)))
      .map((e) => e.id);
    expect(badMuscle).toEqual([]);
  });

  it("形态与阻力类型都有中文标签（加新枚举值不会漏翻）", async () => {
    const all = await listEquipment();
    const missing = all.filter(
      (e) => !EQUIPMENT_FORM_LABELS[e.form] || !RESISTANCE_TYPE_LABELS[e.resistanceType],
    );
    expect(missing.map((e) => e.id)).toEqual([]);
  });
});
