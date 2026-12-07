import type { MuscleGroupId, Region } from "@/domain";

/**
 * 粗检索：把"用户嘴里的部位"翻译成库里的结构化字段。
 *
 * 直接的名称匹配交给 matchesQuery；这里补的是同义词与上下位词，
 * 让「背部」「核心」「腿」这类词能一次带出整组，而不是空结果。
 * 只放中文口语与常见英文缩写，不做模糊纠错。
 */
export const MUSCLE_GROUP_ALIASES: Record<MuscleGroupId, readonly string[]> = {
  chest: ["胸", "胸部", "胸肌", "前胸", "chest", "pec", "pecs"],
  back: ["背", "背部", "后背", "背肌", "back", "lat", "lats"],
  shoulder: ["肩", "肩部", "肩三角", "shoulder", "delt", "delts"],
  arm: ["臂", "手臂", "胳膊", "上臂", "arm", "bicep", "biceps", "tricep", "triceps"],
  abdomen: ["腹", "腹部", "肚子", "核心", "ab", "abs", "core"],
  glute: ["臀", "臀部", "屁股", "glute", "glutes", "butt"],
  thigh: ["腿", "大腿", "股四头", "腘绳", "thigh", "quad", "quads", "hamstring", "hamstrings"],
  calf: ["小腿", "腓肠", "calf", "calves"],
};

export const MUSCLE_REGION_ALIASES: Record<Region, readonly string[]> = {
  "head-neck": ["头", "颈", "脖子", "头颈", "head", "neck"],
  "upper-limb": ["上肢", "手臂", "胳膊", "upper limb"],
  trunk: ["躯干", "核心", "torso", "trunk"],
  "lower-limb": ["下肢", "腿", "腿部", "lower limb", "leg", "legs"],
};

/** 结果排序用：身体从上到下（头颈 → 上肢 → 躯干 → 下肢）。 */
export const REGION_ORDER: Record<Region, number> = {
  "head-neck": 0,
  "upper-limb": 1,
  trunk: 2,
  "lower-limb": 3,
};

/** 同区域内按常见训练顺序（胸 → 背 → 肩 → 臂 → 腹 → 臀 → 腿 → 小腿）。 */
export const GROUP_ORDER: Record<MuscleGroupId, number> = {
  chest: 0,
  back: 1,
  shoulder: 2,
  arm: 3,
  abdomen: 4,
  glute: 5,
  thigh: 6,
  calf: 7,
};

export function normalizeQuery(query: string): string {
  return query.trim().toLowerCase();
}

/**
 * 粗检索命中：先看直接字段，再看同义词。
 * 同义词允许双向包含（「背部」含「背」、「latissimus」含「lat」）。
 */
export function matchesCoarse(
  query: string,
  fields: readonly (string | null | undefined)[],
  aliases: readonly string[] = [],
): boolean {
  const needle = normalizeQuery(query);
  if (!needle) return true;
  const direct = fields.some((field) => (field ?? "").toLowerCase().includes(needle));
  if (direct) return true;
  return aliases.some((alias) => {
    const a = normalizeQuery(alias);
    if (!a) return false;
    return needle.includes(a) || a.includes(needle);
  });
}
