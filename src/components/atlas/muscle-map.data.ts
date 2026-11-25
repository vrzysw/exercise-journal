import type { MuscleGroupId, Region } from "@/domain";

/**
 * 肌群示意图的几何数据（纯数据，无 JSX，可被单测直接 import）。
 *
 * 拆出来的理由：SVG 的"画法"要人看，但"每个肌群/体区是否都有部件"是数据结构问题，
 * 应该由单测锁死——加新肌群却忘了画，测试立刻红。
 *
 * 坐标空间：viewBox 0 0 240 212，正面身体在左（x≈29–95），背面身体在右（x≈145–211）。
 */
export type PartShape =
  | { kind: "rect"; x: number; y: number; w: number; h: number; rx?: number }
  | { kind: "circle"; cx: number; cy: number; r: number };

export type AtlasPart = {
  id: string;
  group: MuscleGroupId;
  side: "front" | "back";
  shape: PartShape;
};

export const FRONT_PARTS: readonly AtlasPart[] = [
  { id: "neck-f", group: "shoulder", side: "front", shape: { kind: "rect", x: 56, y: 32, w: 12, h: 11, rx: 3 } },
  { id: "chest", group: "chest", side: "front", shape: { kind: "rect", x: 44, y: 44, w: 36, h: 26, rx: 7 } },
  { id: "abdomen", group: "abdomen", side: "front", shape: { kind: "rect", x: 49, y: 72, w: 26, h: 34, rx: 5 } },
  { id: "delt-l", group: "shoulder", side: "front", shape: { kind: "circle", cx: 38, cy: 51, r: 7 } },
  { id: "delt-r", group: "shoulder", side: "front", shape: { kind: "circle", cx: 86, cy: 51, r: 7 } },
  { id: "arm-l", group: "arm", side: "front", shape: { kind: "rect", x: 29, y: 60, w: 12, h: 36, rx: 6 } },
  { id: "arm-r", group: "arm", side: "front", shape: { kind: "rect", x: 83, y: 60, w: 12, h: 36, rx: 6 } },
  { id: "thigh-l", group: "thigh", side: "front", shape: { kind: "rect", x: 47, y: 112, w: 13, h: 42, rx: 6 } },
  { id: "thigh-r", group: "thigh", side: "front", shape: { kind: "rect", x: 64, y: 112, w: 13, h: 42, rx: 6 } },
  { id: "calf-l", group: "calf", side: "front", shape: { kind: "rect", x: 48, y: 158, w: 11, h: 38, rx: 5 } },
  { id: "calf-r", group: "calf", side: "front", shape: { kind: "rect", x: 65, y: 158, w: 11, h: 38, rx: 5 } },
];

export const BACK_PARTS: readonly AtlasPart[] = [
  { id: "neck-b", group: "shoulder", side: "back", shape: { kind: "rect", x: 172, y: 32, w: 12, h: 11, rx: 3 } },
  { id: "traps", group: "back", side: "back", shape: { kind: "rect", x: 160, y: 44, w: 36, h: 26, rx: 7 } },
  { id: "lats", group: "back", side: "back", shape: { kind: "rect", x: 164, y: 72, w: 28, h: 34, rx: 5 } },
  { id: "delt-bl", group: "shoulder", side: "back", shape: { kind: "circle", cx: 154, cy: 51, r: 7 } },
  { id: "delt-br", group: "shoulder", side: "back", shape: { kind: "circle", cx: 202, cy: 51, r: 7 } },
  { id: "tri-l", group: "arm", side: "back", shape: { kind: "rect", x: 145, y: 60, w: 12, h: 36, rx: 6 } },
  { id: "tri-r", group: "arm", side: "back", shape: { kind: "rect", x: 199, y: 60, w: 12, h: 36, rx: 6 } },
  { id: "glute-l", group: "glute", side: "back", shape: { kind: "circle", cx: 171, cy: 112, r: 10 } },
  { id: "glute-r", group: "glute", side: "back", shape: { kind: "circle", cx: 185, cy: 112, r: 10 } },
  { id: "ham-l", group: "thigh", side: "back", shape: { kind: "rect", x: 163, y: 124, w: 13, h: 30, rx: 6 } },
  { id: "ham-r", group: "thigh", side: "back", shape: { kind: "rect", x: 180, y: 124, w: 13, h: 30, rx: 6 } },
  { id: "calf-bl", group: "calf", side: "back", shape: { kind: "rect", x: 164, y: 158, w: 11, h: 34, rx: 5 } },
  { id: "calf-br", group: "calf", side: "back", shape: { kind: "rect", x: 181, y: 158, w: 11, h: 34, rx: 5 } },
];

export const ATLAS_PARTS: readonly AtlasPart[] = [...FRONT_PARTS, ...BACK_PARTS];

/** 头（不参与高亮，只做轮廓；示意图不画五官） */
export const HEADS = [
  { cx: 62, cy: 20 },
  { cx: 178, cy: 20 },
] as const;

/** 体区 → 肌群。改这里等于改"筛选这个体区时点亮哪几块"，单测会核对覆盖。 */
export const REGION_GROUPS: Record<Region, MuscleGroupId[]> = {
  "head-neck": ["shoulder"],
  "upper-limb": ["shoulder", "arm"],
  trunk: ["chest", "abdomen", "back"],
  "lower-limb": ["glute", "thigh", "calf"],
};

export const GROUP_LABELS: Record<MuscleGroupId, string> = {
  chest: "胸部",
  back: "背部",
  shoulder: "肩部",
  arm: "手臂",
  abdomen: "腹部",
  glute: "臀部",
  thigh: "大腿",
  calf: "小腿",
};

export const REGION_LABELS: Record<Region, string> = {
  "head-neck": "头颈",
  "upper-limb": "上肢",
  trunk: "躯干",
  "lower-limb": "下肢",
};

export function isPartActive(part: AtlasPart, group?: MuscleGroupId, region?: Region): boolean {
  if (group) return part.group === group;
  if (region) return REGION_GROUPS[region].includes(part.group);
  return false;
}
