import type { Difficulty, Id, Slug } from "./common";
import type { MuscleId } from "./muscle";
import type { EquipmentId } from "./equipment";

/**
 * 动作模式：训练计划编排的真正单位。
 * 用 6 个基本模式覆盖绝大多数抗阻动作，不做"胸/背/腿"式循环分类
 * （那会把"深蹲"和"腿举"混为一谈，训练逻辑上是两回事）。
 */
export type MovementPattern = "push" | "pull" | "squat" | "hinge" | "carry" | "rotate";

/** 运动平面：决策用的第二维度，防止计划长期缺失某一平面 */
export type MovementPlane = "sagittal" | "frontal" | "transverse";

export type ExerciseId = Id;

export interface Exercise {
  id: ExerciseId;
  slug: Slug;
  nameZh: string;
  nameEn: string;
  pattern: MovementPattern;
  plane: MovementPlane;
  /** 复合动作 vs 孤立动作：直接影响训练量与安排顺序 */
  isCompound: boolean;
  /** 主要发力肌群 —— 关系由动作单向拥有 */
  primaryMuscleIds: MuscleId[];
  /** 协同肌群 */
  secondaryMuscleIds: MuscleId[];
  /** 可用器械：一个动作常有多个器械变体 */
  equipmentIds: EquipmentId[];
  difficulty: Difficulty;
  /** 动作要领，按执行顺序 */
  instructions: string[];
  safetyNotes: string[];
}

export const MOVEMENT_PATTERN_LABELS: Record<MovementPattern, string> = {
  push: "推",
  pull: "拉",
  squat: "蹲",
  hinge: "髋铰链",
  carry: "负重行走",
  rotate: "旋转",
};

export const MOVEMENT_PLANE_LABELS: Record<MovementPlane, string> = {
  sagittal: "矢状面",
  frontal: "冠状面",
  transverse: "水平面",
};
