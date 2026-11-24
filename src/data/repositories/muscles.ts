import type { Equipment, Exercise, Muscle, MuscleGroupId, Region } from "@/domain";
import { EQUIPMENT, EXERCISES, MUSCLES } from "../mock";

/**
 * 仓储层约定（全项目统一，改一次要三思）：
 * 1) 全部返回 Promise。现在 mock 同步返回，但**签名是异步的**——
 *    这样将来换成 Supabase/HTTP 时，调用方一行都不用改。
 *    代价：客户端组件不能直接取数，必须由服务端组件取好传下去（这是好事）。
 * 2) 返回 readonly 数组，防止页面里顺手 push 污染"数据库"。
 * 3) 只在这里出现 mock import。页面直接 import mock 会被约定禁止。
 */

const byId = new Map(MUSCLES.map((m) => [m.id, m]));
const bySlug = new Map(MUSCLES.map((m) => [m.slug, m]));

export async function listMuscles(): Promise<readonly Muscle[]> {
  return MUSCLES;
}

export async function getMuscleBySlug(slug: string): Promise<Muscle | null> {
  return bySlug.get(slug) ?? null;
}

export async function getMuscleById(id: string): Promise<Muscle | null> {
  return byId.get(id) ?? null;
}

export async function listMusclesByRegion(region: Region): Promise<readonly Muscle[]> {
  return MUSCLES.filter((m) => m.region === region);
}

export async function listMusclesByGroup(group: MuscleGroupId): Promise<readonly Muscle[]> {
  return MUSCLES.filter((m) => m.group === group);
}

/** 关系反查：动作单向拥有 primaryMuscleIds，肌肉侧从这里派生 */
export async function listExercisesForMuscle(muscleId: string): Promise<readonly Exercise[]> {
  return EXERCISES.filter(
    (x) => x.primaryMuscleIds.includes(muscleId) || x.secondaryMuscleIds.includes(muscleId),
  );
}

/** 关系反查：器械单向拥有 targetMuscleIds */
export async function listEquipmentForMuscle(muscleId: string): Promise<readonly Equipment[]> {
  return EQUIPMENT.filter((e) => e.targetMuscleIds.includes(muscleId));
}

/**
 * 关系反查（二级）：把这块肌肉的**动作所用的器械**汇总出来。
 *
 * 为什么需要它：`listEquipmentForMuscle` 只能拿到"直接把这块肌肉列为目标"的器械，
 * 而杠铃、哑铃这类通用载荷按数据规则不写目标肌群——结果胸大肌页面上只剩龙门架，
 * 用户会以为"练胸不用器械"。走一步：肌肉 → 动作 → 器械，才是训练者脑子里的路径。
 *
 * 返回按「关联动作数」降序，附上串起它们的动作 slug（页面上要能点回去）。
 */
export interface MuscleEquipmentUsage {
  equipment: Equipment;
  exerciseSlugs: readonly string[];
}

export async function listEquipmentUsageForMuscle(
  muscleId: string,
): Promise<readonly MuscleEquipmentUsage[]> {
  const related = EXERCISES.filter(
    (x) => x.primaryMuscleIds.includes(muscleId) || x.secondaryMuscleIds.includes(muscleId),
  );

  const usage = new Map<string, string[]>();
  for (const ex of related) {
    for (const eqId of ex.equipmentIds) {
      const list = usage.get(eqId) ?? [];
      list.push(ex.slug);
      usage.set(eqId, list);
    }
  }

  const byEquipmentId = new Map(EQUIPMENT.map((e) => [e.id, e]));
  return [...usage.entries()]
    .map(([eqId, slugs]) => {
      const equipment = byEquipmentId.get(eqId);
      return equipment ? { equipment, exerciseSlugs: slugs as readonly string[] } : null;
    })
    .filter((x): x is MuscleEquipmentUsage => x !== null)
    .sort(
      (a, b) =>
        b.exerciseSlugs.length - a.exerciseSlugs.length ||
        a.equipment.nameZh.localeCompare(b.equipment.nameZh, "zh"),
    );
}
