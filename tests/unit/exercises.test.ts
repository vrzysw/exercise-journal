import { describe, expect, it } from "vitest";
import type { MovementPattern } from "@/domain";
import { listEquipment } from "@/data/repositories/equipment";
import { listExercises } from "@/data/repositories/exercises";
import { listMuscles } from "@/data/repositories/muscles";

const PATTERNS: MovementPattern[] = ["push", "pull", "squat", "hinge", "carry", "rotate"];

describe("动作库：M1-2 的六模式均衡与可执行性", () => {
  it("六个模式每个至少 15 个动作（计划编排才有得选）", async () => {
    const exercises = await listExercises();
    for (const pattern of PATTERNS) {
      const count = exercises.filter((e) => e.pattern === pattern).length;
      expect(count, `模式 ${pattern} 只有 ${count} 个`).toBeGreaterThanOrEqual(15);
    }
  });

  it("每个动作至少 3 条要领（少于 3 条等于没教）", async () => {
    const exercises = await listExercises();
    const short = exercises.filter((e) => e.instructions.length < 3);
    expect(short.map((e) => e.id)).toEqual([]);
  });

  it("每个动作至少 1 条安全提示", async () => {
    const exercises = await listExercises();
    const noNote = exercises.filter((e) => e.safetyNotes.length < 1);
    expect(noNote.map((e) => e.id)).toEqual([]);
  });

  it("动作出处全部诚实标成「编辑内容」（没有一条假装权威）", async () => {
    const exercises = await listExercises();
    const pretending = exercises.filter((e) => e.data.verified).map((e) => e.id);
    expect(pretending).toEqual([]);
    for (const e of exercises) {
      expect(e.data.note, `${e.id} 缺少 note`).toBeTruthy();
    }
  });

  it("每个动作都有主发力肌群，且引用的肌肉与器械 id 都存在", async () => {
    const [exercises, muscles, equipment] = await Promise.all([
      listExercises(),
      listMuscles(),
      listEquipment(),
    ]);
    const muscleIds = new Set(muscles.map((m) => m.id));
    const equipmentIds = new Set(equipment.map((e) => e.id));

    for (const exercise of exercises) {
      expect(exercise.primaryMuscleIds.length, `${exercise.id} 没有主发力肌群`).toBeGreaterThan(0);
      for (const id of [...exercise.primaryMuscleIds, ...exercise.secondaryMuscleIds]) {
        expect(muscleIds.has(id), `${exercise.id} 引用了不存在的肌肉 ${id}`).toBe(true);
      }
      for (const id of exercise.equipmentIds) {
        expect(equipmentIds.has(id), `${exercise.id} 引用了不存在的器械 ${id}`).toBe(true);
      }
    }
  });

  it("60 块肌肉没有一块是孤儿（至少被一个动作引用）", async () => {
    const [exercises, muscles] = await Promise.all([listExercises(), listMuscles()]);
    const used = new Set<string>();
    for (const e of exercises) {
      for (const id of [...e.primaryMuscleIds, ...e.secondaryMuscleIds]) used.add(id);
    }
    const orphans = muscles.filter((m) => !used.has(m.id)).map((m) => m.id);
    expect(orphans).toEqual([]);
  });
});
