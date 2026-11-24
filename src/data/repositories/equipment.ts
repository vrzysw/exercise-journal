import type { Equipment, Exercise, MovementPattern, Muscle, ResistanceType } from "@/domain";
import { EQUIPMENT, EXERCISES, MUSCLES } from "../mock";

const bySlug = new Map(EQUIPMENT.map((e) => [e.slug, e]));
const byId = new Map(EQUIPMENT.map((e) => [e.id, e]));
const muscleById = new Map(MUSCLES.map((m) => [m.id, m]));

export async function listEquipment(): Promise<readonly Equipment[]> {
  return EQUIPMENT;
}

export async function getEquipmentById(id: string): Promise<Equipment | null> {
  return byId.get(id) ?? null;
}

export async function getEquipmentBySlug(slug: string): Promise<Equipment | null> {
  return bySlug.get(slug) ?? null;
}

export async function listEquipmentByResistanceType(
  type: ResistanceType,
): Promise<readonly Equipment[]> {
  return EQUIPMENT.filter((e) => e.resistanceType === type);
}

/** 反向补全：把 targetMuscleIds 解析成实体，列表页渲染"目标肌群"要用 */
export async function resolveTargetMuscles(equipment: Equipment): Promise<readonly Muscle[]> {
  return equipment.targetMuscleIds
    .map((id) => muscleById.get(id))
    .filter((m): m is Muscle => Boolean(m));
}

/** 器械反向能查到哪些动作：动作侧拥有 equipmentIds，这里只做筛选 */
export async function listExercisesForEquipment(
  equipmentId: string,
): Promise<readonly Exercise[]> {
  return EXERCISES.filter((x) => x.equipmentIds.includes(equipmentId));
}

export async function listEquipmentByPattern(
  pattern: MovementPattern,
): Promise<readonly Equipment[]> {
  const allowed = new Set(
    EXERCISES.filter((x) => x.pattern === pattern).flatMap((x) => x.equipmentIds),
  );
  return EQUIPMENT.filter((e) => allowed.has(e.id));
}
