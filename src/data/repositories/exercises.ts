import type { Equipment, Exercise, MovementPattern, Muscle } from "@/domain";
import { EQUIPMENT, EXERCISES, MUSCLES } from "../mock";

const bySlug = new Map(EXERCISES.map((x) => [x.slug, x]));
const byId = new Map(EXERCISES.map((x) => [x.id, x]));
const muscleById = new Map(MUSCLES.map((m) => [m.id, m]));
const equipmentById = new Map(EQUIPMENT.map((e) => [e.id, e]));

export async function listExercises(): Promise<readonly Exercise[]> {
  return EXERCISES;
}

export async function getExerciseBySlug(slug: string): Promise<Exercise | null> {
  return bySlug.get(slug) ?? null;
}

export async function listExercisesByPattern(
  pattern: MovementPattern,
): Promise<readonly Exercise[]> {
  return EXERCISES.filter((x) => x.pattern === pattern);
}

export async function resolvePrimaryMuscles(
  exercise: Exercise,
): Promise<readonly Muscle[]> {
  return exercise.primaryMuscleIds
    .map((id) => muscleById.get(id))
    .filter((m): m is Muscle => Boolean(m));
}

export async function resolveSecondaryMuscles(
  exercise: Exercise,
): Promise<readonly Muscle[]> {
  return exercise.secondaryMuscleIds
    .map((id) => muscleById.get(id))
    .filter((m): m is Muscle => Boolean(m));
}

export async function resolveEquipment(
  exercise: Exercise,
): Promise<readonly Equipment[]> {
  return exercise.equipmentIds
    .map((id) => equipmentById.get(id))
    .filter((e): e is Equipment => Boolean(e));
}

export async function getExerciseById(id: string): Promise<Exercise | null> {
  return byId.get(id) ?? null;
}

/**
 * 整张 id → 动作 的索引。
 * 日志里存的是 exerciseId，列表/详情要显示名字与模式——
 * 逐条 await getExerciseById 会变成 N 次读，这里一次给全。
 */
export async function getExerciseIndex(): Promise<ReadonlyMap<string, Exercise>> {
  return byId;
}
