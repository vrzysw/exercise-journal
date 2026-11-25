import type { Difficulty, Id, Provenance, Slug } from "./common";
import type { MuscleId } from "./muscle";

/**
 * 阻力类型：器械的第一检索轴。
 * 不用"无氧/有氧"这种代谢分类——它描述的是训练效果，不是器械本身。
 */
export type ResistanceType =
  | "free-weight" // 自由重量
  | "machine" // 固定器械
  | "bodyweight" // 自重
  | "band" // 弹力
  | "cardio" // 有氧器械
  | "support"; // 支撑器材：本身不提供阻力，但动作离不开它（训练凳、深蹲架、单杠）

/** 器械形态，第二检索轴（可选，用于细分筛选） */
export type EquipmentForm =
  | "barbell"
  | "dumbbell"
  | "kettlebell"
  | "rack"
  | "cable"
  | "plate-loaded"
  | "selectorized" // 插销配重
  | "bench"
  | "band"
  | "box" // 跳箱/台阶这类高度件
  | "mat" // 垫子：不提供阻力，但决定动作能不能做
  | "accessory" // 配件：地雷管、绳索手柄、负重背心、固定带
  | "machine-cardio";

export type EquipmentId = Id;

export interface Equipment {
  id: EquipmentId;
  slug: Slug;
  nameZh: string;
  nameEn: string;
  resistanceType: ResistanceType;
  form: EquipmentForm;
  /** 目标肌群：单向拥有关系，肌肉侧的"相关器械"由此反查 */
  targetMuscleIds: MuscleId[];
  /** 调节/设置步骤，按操作顺序写 */
  setup: string[];
  /** 安全注意：不写"注意安全"这种废话，写具体风险 */
  safetyNotes: string[];
  difficulty: Difficulty;
  /** 替代方案：没这台器械时用什么顶上 */
  alternativeIds: EquipmentId[];
  imageRef: string | null;
  /** 内容校对视：器械用法是操作常识，但仍标注出处 */
  usage: Provenance;
}

export const RESISTANCE_TYPE_LABELS: Record<ResistanceType, string> = {
  "free-weight": "自由重量",
  machine: "固定器械",
  bodyweight: "自重",
  band: "弹力",
  cardio: "有氧",
  support: "支撑器材",
};

export const EQUIPMENT_FORM_LABELS: Record<EquipmentForm, string> = {
  barbell: "杠铃",
  dumbbell: "哑铃",
  kettlebell: "壶铃",
  rack: "支架/架",
  cable: "绳索",
  "plate-loaded": "挂片式",
  selectorized: "配重片式",
  bench: "训练凳",
  band: "弹力带",
  box: "跳箱/台阶",
  mat: "垫子",
  accessory: "配件",
  "machine-cardio": "有氧机",
};
