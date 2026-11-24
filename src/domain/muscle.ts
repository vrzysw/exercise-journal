import type { Id, Provenance, Slug } from "./common";

/** 身体部位：解剖学第一层分区，最稳定，几乎不会改 */
export type Region = "head-neck" | "upper-limb" | "trunk" | "lower-limb";

/** 肌群：训练语境的实际检索单位（比解剖分区粗、比单块肌肉细） */
export type MuscleGroupId =
  | "chest"
  | "back"
  | "shoulder"
  | "arm"
  | "abdomen"
  | "glute"
  | "thigh"
  | "calf";

/** 层次：浅层/深层，影响触诊与训练动作选择 */
export type MuscleLayer = "superficial" | "deep";

/** 关节动作：用解剖学标准术语，不用"练胸/练背"这种训练口语 */
export type JointAction =
  | "flexion"
  | "extension"
  | "abduction"
  | "adduction"
  | "internal-rotation"
  | "external-rotation"
  | "horizontal-adduction"
  | "horizontal-abduction"
  | "plantarflexion"
  | "dorsiflexion"
  | "elevation"
  | "depression"
  | "retraction"
  | "protraction"
  | "spinal-flexion"
  | "spinal-extension"
  | "lateral-flexion";

export type MuscleId = Id;

export interface Muscle {
  id: MuscleId;
  slug: Slug;
  nameZh: string;
  nameEn: string;
  /** 拉丁名，解剖学检索的硬通货；不确定就 null */
  latinName: string | null;
  region: Region;
  group: MuscleGroupId;
  layer: MuscleLayer;
  /** 起点（起点/附着端），未校对＝null */
  origin: string | null;
  /** 止点 */
  insertion: string | null;
  /** 神经支配 */
  innervation: string | null;
  /** 功能：一句话一条，人话描述 */
  functions: string[];
  /** 结构化的关节动作，供筛选与关联动作使用 */
  jointActions: JointAction[];
  /** 解剖字段的可信度。functions/jointActions 为通识，不受此标记约束 */
  anatomy: Provenance;
  /** 示意图引用，一期为空，留给后续 3D/插画 */
  imageRef: string | null;
  /**
   * 注意：这里**不存** relatedExerciseIds / relatedEquipmentIds。
   * 关系由 exercise.primaryMuscleIds / equipment.targetMuscleIds 单向拥有，
   * 肌肉侧通过 selector 反查，避免双向同步地狱。
   */
}

/** 展示用的分组元数据，顺序即页面顺序 */
export interface MuscleGroupMeta {
  id: MuscleGroupId;
  label: string;
  labelEn: string;
  region: Region;
}

export const MUSCLE_GROUPS: MuscleGroupMeta[] = [
  { id: "chest", label: "胸", labelEn: "Chest", region: "trunk" },
  { id: "back", label: "背", labelEn: "Back", region: "trunk" },
  { id: "shoulder", label: "肩", labelEn: "Shoulder", region: "upper-limb" },
  { id: "arm", label: "臂", labelEn: "Arm", region: "upper-limb" },
  { id: "abdomen", label: "腹", labelEn: "Abdomen", region: "trunk" },
  { id: "glute", label: "臀", labelEn: "Glute", region: "lower-limb" },
  { id: "thigh", label: "腿", labelEn: "Thigh", region: "lower-limb" },
  { id: "calf", label: "小腿", labelEn: "Calf", region: "lower-limb" },
];

export const REGION_LABELS: Record<Region, string> = {
  "head-neck": "头颈",
  "upper-limb": "上肢",
  trunk: "躯干",
  "lower-limb": "下肢",
};

export const LAYER_LABELS: Record<MuscleLayer, string> = {
  superficial: "浅层",
  deep: "深层",
};

export const JOINT_ACTION_LABELS: Record<JointAction, string> = {
  flexion: "屈",
  extension: "伸",
  abduction: "外展",
  adduction: "内收",
  "internal-rotation": "内旋",
  "external-rotation": "外旋",
  "horizontal-adduction": "水平内收",
  "horizontal-abduction": "水平外展",
  plantarflexion: "跖屈",
  dorsiflexion: "背屈",
  elevation: "上提",
  depression: "下压",
  retraction: "后缩",
  protraction: "前伸",
  "spinal-flexion": "脊柱屈",
  "spinal-extension": "脊柱伸",
  "lateral-flexion": "侧屈",
};
