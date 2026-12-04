import type { Muscle, MuscleGroupId, MuscleLayer, Region } from "@/domain";

import type { PartShape } from "./muscle-map.data";

/**
 * /muscles/atlas 的三视图几何数据与定位提示（M9-7）。
 *
 * 这里只放纯数据 / 纯函数，**不 import React**：
 *   - 单测可以在 node 环境直接 import（vitest 不能解析 jsx）；
 *   - 客户端组件（MuscleAtlasViewer）只负责把数据画出来。
 *
 * 坐标一律基于单个视图的 viewBox `0 0 160 240`（2:3，和真人比例接近）。
 * 形状只是「肌群位置示意」，不表示肌肉形态——页面上也有同样的说明。
 */

export const ATLAS_VIEW_WIDTH = 160;
export const ATLAS_VIEW_HEIGHT = 240;

export type AtlasViewId = "front" | "side" | "back";

export const ATLAS_VIEW_IDS: readonly AtlasViewId[] = ["front", "side", "back"];

/** 视图内色块画在身体的哪一侧：只影响画法，不影响「能不能看到」。 */
export type AtlasPartSide = "left" | "right" | "center";

export interface AtlasViewPart {
  id: string;
  group: MuscleGroupId;
  side: AtlasPartSide;
  shape: PartShape;
}

export interface AtlasView {
  id: AtlasViewId;
  label: string;
  labelEn: string;
  /** 窄屏 / 按钮组里的短标签。 */
  short: string;
  /** 正面、背面有中线；侧面没有。 */
  midline: boolean;
  head: { cx: number; cy: number; r: number };
  parts: readonly AtlasViewPart[];
}

const HEAD = { cx: 80, cy: 24, r: 12 } as const;

/** 正面：胸、腹、肩、臂、腿、小腿。 */
const FRONT_VIEW: AtlasView = {
  id: "front",
  label: "正面",
  labelEn: "Front",
  short: "正",
  midline: true,
  head: HEAD,
  parts: [
    { id: "front-neck", group: "shoulder", side: "center", shape: { kind: "rect", x: 74, y: 38, w: 12, h: 10, rx: 3 } },
    { id: "front-delt-left", group: "shoulder", side: "left", shape: { kind: "circle", cx: 54, cy: 66, r: 9 } },
    { id: "front-delt-right", group: "shoulder", side: "right", shape: { kind: "circle", cx: 106, cy: 66, r: 9 } },
    { id: "front-chest", group: "chest", side: "center", shape: { kind: "rect", x: 62, y: 54, w: 36, h: 32, rx: 7 } },
    { id: "front-abdomen", group: "abdomen", side: "center", shape: { kind: "rect", x: 66, y: 90, w: 28, h: 44, rx: 5 } },
    { id: "front-arm-left", group: "arm", side: "left", shape: { kind: "rect", x: 44, y: 70, w: 13, h: 64, rx: 6 } },
    { id: "front-arm-right", group: "arm", side: "right", shape: { kind: "rect", x: 103, y: 70, w: 13, h: 64, rx: 6 } },
    { id: "front-thigh-left", group: "thigh", side: "left", shape: { kind: "rect", x: 64, y: 142, w: 14, h: 50, rx: 6 } },
    { id: "front-thigh-right", group: "thigh", side: "right", shape: { kind: "rect", x: 82, y: 142, w: 14, h: 50, rx: 6 } },
    { id: "front-calf-left", group: "calf", side: "left", shape: { kind: "rect", x: 66, y: 196, w: 12, h: 36, rx: 5 } },
    { id: "front-calf-right", group: "calf", side: "right", shape: { kind: "rect", x: 82, y: 196, w: 12, h: 36, rx: 5 } },
  ],
};

/** 背面：斜方、背阔、竖脊、臀、腘绳、小腿。 */
const BACK_VIEW: AtlasView = {
  id: "back",
  label: "背面",
  labelEn: "Back",
  short: "背",
  midline: true,
  head: HEAD,
  parts: [
    { id: "back-neck", group: "shoulder", side: "center", shape: { kind: "rect", x: 74, y: 38, w: 12, h: 10, rx: 3 } },
    { id: "back-delt-left", group: "shoulder", side: "left", shape: { kind: "circle", cx: 54, cy: 66, r: 9 } },
    { id: "back-delt-right", group: "shoulder", side: "right", shape: { kind: "circle", cx: 106, cy: 66, r: 9 } },
    { id: "back-traps", group: "back", side: "center", shape: { kind: "rect", x: 62, y: 54, w: 36, h: 24, rx: 6 } },
    { id: "back-lats", group: "back", side: "center", shape: { kind: "rect", x: 64, y: 78, w: 32, h: 34, rx: 6 } },
    { id: "back-erector", group: "back", side: "center", shape: { kind: "rect", x: 76, y: 78, w: 8, h: 54, rx: 3 } },
    { id: "back-arm-left", group: "arm", side: "left", shape: { kind: "rect", x: 44, y: 70, w: 13, h: 64, rx: 6 } },
    { id: "back-arm-right", group: "arm", side: "right", shape: { kind: "rect", x: 103, y: 70, w: 13, h: 64, rx: 6 } },
    { id: "back-glute-left", group: "glute", side: "left", shape: { kind: "circle", cx: 70, cy: 148, r: 11 } },
    { id: "back-glute-right", group: "glute", side: "right", shape: { kind: "circle", cx: 90, cy: 148, r: 11 } },
    { id: "back-ham-left", group: "thigh", side: "left", shape: { kind: "rect", x: 63, y: 160, w: 14, h: 34, rx: 6 } },
    { id: "back-ham-right", group: "thigh", side: "right", shape: { kind: "rect", x: 83, y: 160, w: 14, h: 34, rx: 6 } },
    { id: "back-calf-left", group: "calf", side: "left", shape: { kind: "rect", x: 66, y: 198, w: 12, h: 34, rx: 5 } },
    { id: "back-calf-right", group: "calf", side: "right", shape: { kind: "rect", x: 82, y: 198, w: 12, h: 34, rx: 5 } },
  ],
};

/** 侧面：胸在身体前缘、背在后缘，臀在最后，手臂贴身。 */
const SIDE_VIEW: AtlasView = {
  id: "side",
  label: "侧面",
  labelEn: "Side",
  short: "侧",
  midline: false,
  head: HEAD,
  parts: [
    { id: "side-neck", group: "shoulder", side: "center", shape: { kind: "rect", x: 74, y: 38, w: 12, h: 10, rx: 3 } },
    { id: "side-shoulder", group: "shoulder", side: "center", shape: { kind: "circle", cx: 80, cy: 66, r: 10 } },
    { id: "side-chest", group: "chest", side: "center", shape: { kind: "rect", x: 62, y: 54, w: 20, h: 30, rx: 5 } },
    { id: "side-back", group: "back", side: "center", shape: { kind: "rect", x: 82, y: 54, w: 16, h: 54, rx: 5 } },
    { id: "side-abdomen", group: "abdomen", side: "center", shape: { kind: "rect", x: 64, y: 88, w: 22, h: 44, rx: 5 } },
    { id: "side-arm", group: "arm", side: "right", shape: { kind: "rect", x: 96, y: 70, w: 12, h: 62, rx: 6 } },
    { id: "side-glute", group: "glute", side: "center", shape: { kind: "circle", cx: 94, cy: 148, r: 12 } },
    { id: "side-thigh", group: "thigh", side: "center", shape: { kind: "rect", x: 72, y: 146, w: 22, h: 48, rx: 7 } },
    { id: "side-calf", group: "calf", side: "center", shape: { kind: "rect", x: 74, y: 196, w: 20, h: 36, rx: 6 } },
  ],
};

export const ATLAS_VIEWS: readonly AtlasView[] = [FRONT_VIEW, SIDE_VIEW, BACK_VIEW];

/** 视图 id → 视图，便于按 id 取部件（单测与视图切换都用它）。 */
export const ATLAS_VIEW_BY_ID: Readonly<Record<AtlasViewId, AtlasView>> = {
  front: FRONT_VIEW,
  side: SIDE_VIEW,
  back: BACK_VIEW,
};

export type ViewSideHint = "left" | "right" | "bilateral" | "center";

export type VerticalBand = "upper" | "middle" | "lower";

export interface MuscleViewHint {
  /** 这块肌肉能在哪几面看到；preferredView 一定在里面。 */
  views: readonly AtlasViewId[];
  /** 选中时默认切到哪一面。 */
  preferredView: AtlasViewId;
  /** 左右侧别提示（bilateral = 两侧都有，center = 躯干中线）。 */
  side: ViewSideHint;
  /** 垂直带，用来在信息卡 / 图例里给一个位置感。 */
  band: VerticalBand;
}

const PREFERRED_VIEW: Readonly<Record<MuscleGroupId, AtlasViewId>> = {
  chest: "front",
  back: "back",
  shoulder: "front",
  arm: "front",
  abdomen: "front",
  glute: "back",
  thigh: "front",
  calf: "back",
};

const SIDE_HINT: Readonly<Record<MuscleGroupId, ViewSideHint>> = {
  chest: "bilateral",
  back: "bilateral",
  shoulder: "bilateral",
  arm: "bilateral",
  abdomen: "center",
  glute: "bilateral",
  thigh: "bilateral",
  calf: "bilateral",
};

const BAND: Readonly<Record<MuscleGroupId, VerticalBand>> = {
  chest: "upper",
  back: "middle",
  shoulder: "upper",
  arm: "upper",
  abdomen: "middle",
  glute: "lower",
  thigh: "lower",
  calf: "lower",
};

/** group → 实际出现它的视图（按 front / side / back 顺序，由数据推导，避免手写漂移）。 */
const GROUP_VIEWS = new Map<MuscleGroupId, AtlasViewId[]>();
for (const view of ATLAS_VIEWS) {
  for (const part of view.parts) {
    const views = GROUP_VIEWS.get(part.group) ?? [];
    if (!views.includes(view.id)) views.push(view.id);
    GROUP_VIEWS.set(part.group, views);
  }
}

function hintFor(group: MuscleGroupId): MuscleViewHint {
  const present = [...(GROUP_VIEWS.get(group) ?? ATLAS_VIEW_IDS)];
  const preferred = PREFERRED_VIEW[group];
  if (!present.includes(preferred)) present.unshift(preferred);
  return {
    views: present,
    preferredView: preferred,
    side: SIDE_HINT[group],
    band: BAND[group],
  };
}

/**
 * 8 个肌群 → 三视图定位提示。
 * 校验：每块肌肉至少能在一面看到；preferredView 一定在 views 里。
 */
export const MUSCLE_VIEW_HINTS: Readonly<Record<MuscleGroupId, MuscleViewHint>> = {
  chest: hintFor("chest"),
  back: hintFor("back"),
  shoulder: hintFor("shoulder"),
  arm: hintFor("arm"),
  abdomen: hintFor("abdomen"),
  glute: hintFor("glute"),
  thigh: hintFor("thigh"),
  calf: hintFor("calf"),
};

/** 未知肌群 / 未知体区时的兜底：三面都能看，正面优先，中线，中段。 */
export const DEFAULT_MUSCLE_VIEW_HINT: MuscleViewHint = {
  views: ATLAS_VIEW_IDS,
  preferredView: "front",
  side: "bilateral",
  band: "middle",
};

/**
 * 由 region + group 推出视图提示。
 *
 * - 头颈区（目前只有肩胛提肌）强制归到 upper 带，即使它挂的是 back 肌群；
 * - 未知 group（运行时数据脏了）走兜底，不让页面崩。
 */
export function viewHintForMuscle(
  muscle: Pick<Muscle, "region" | "group">,
): MuscleViewHint {
  const base: MuscleViewHint | undefined = MUSCLE_VIEW_HINTS[muscle.group];
  if (!base) return DEFAULT_MUSCLE_VIEW_HINT;
  if (muscle.region === "head-neck") {
    return { ...base, band: "upper" };
  }
  return base;
}

/**
 * 客户端组件只需要这些短字段。
 * origin / insertion / innervation 等长文本留在服务端详情页，不进图谱页的 props。
 */
export interface AtlasMuscleVM {
  id: string;
  slug: string;
  nameZh: string;
  nameEn: string;
  latinName: string | null;
  region: Region;
  group: MuscleGroupId;
  layer: MuscleLayer;
  /** functions[0]；没有功能描述时为空串。 */
  primaryFunction: string;
  /** 主发力动作名前 3 条（服务端算好）。 */
  topExercises: readonly string[];
}
