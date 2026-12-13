/**
 * 领域层唯一出口。
 * 页面永远 `import { ... } from "@/domain"`，不通进子文件——
 * 这样将来把 muscle.ts 拆成 muscle.ts + muscle-groups.ts 时，没有调用方需要改。
 */
export type {
  AuditMeta,
  Difficulty,
  Id,
  IsoDate,
  IsoDateTime,
  Provenance,
  Slug,
  SourceRef,
} from "./common";
export { DIFFICULTY_LABELS } from "./common";

export type {
  JointAction,
  Muscle,
  MuscleGroupId,
  MuscleId,
  MuscleLayer,
  Region,
} from "./muscle";
export {
  JOINT_ACTION_LABELS,
  LAYER_LABELS,
  MUSCLE_GROUPS,
  REGION_LABELS,
} from "./muscle";

export type {
  Equipment,
  EquipmentForm,
  EquipmentId,
  ResistanceType,
} from "./equipment";
export { EQUIPMENT_FORM_LABELS, RESISTANCE_TYPE_LABELS } from "./equipment";

export type {
  Exercise,
  ExerciseId,
  MovementPattern,
  MovementPlane,
} from "./exercise";
export { MOVEMENT_PATTERN_LABELS, MOVEMENT_PLANE_LABELS } from "./exercise";

export type {
  Food,
  FoodCategory,
  FoodId,
  FoodSuitability,
  MacroFilter,
  MacroPer100g,
  MealItem,
  MealSlot,
  MealTemplate,
  MealTemplateId,
} from "./nutrition";
export {
  FOOD_CATEGORY_LABELS,
  FOOD_SUITABILITY_LABELS,
  FOOD_SUITABILITY_NOTE,
  MEAL_SLOT_LABELS,
  matchesMacroFilter,
} from "./nutrition";

export type {
  BodyMetric,
  DietLogEntry,
  JournalStore,
  LogId,
  Routine,
  RoutineItem,
  WorkoutLog,
  WorkoutSet,
} from "./journal";
export { DEMO_ID_PREFIX, EMPTY_JOURNAL_STORE, JOURNAL_STORE_VERSION, isDemoId } from "./journal";

export type {
  BodyWeightSample,
  ExerciseSession,
  HistoryOptions,
  PersonalRecords,
  RecordEntry,
  RelativeStrengthRow,
  SessionRecordFlags,
  TrainedExercise,
} from "./progress";
export {
  BODY_WEIGHT_STALE_DAYS,
  bodyWeightOn,
  buildExerciseHistory,
  computePersonalRecords,
  describeSessionRecords,
  estimateOneRm,
  listRelativeStrength,
  relativeStrengthFromSummary,
  listTrainedExercises,
  setVolume,
} from "./progress";

export type { LastSetPerformance, ProgressionOptions, ProgressionSuggestion } from "./progression";
export {
  DEFAULT_MAX_RPE,
  DEFAULT_STEP_KG,
  DEFAULT_TARGET_REPS,
  MAX_INCREASE_KG,
  findLastSet,
  suggestNextWeight,
} from "./progression";
