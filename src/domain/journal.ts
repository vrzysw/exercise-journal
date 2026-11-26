import type { Id, IsoDate, IsoDateTime } from "./common";
import type { ExerciseId } from "./exercise";
import type { FoodId, MealSlot } from "./nutrition";

/**
 * 日志域与知识库域的关键差别：
 * 知识库是 public-read（谁看都一样），日志是 owner-only（只属于本人）。
 * 所以这里所有实体的 id 都是「本地生成」，且**不存引用的完整对象**，只存外键。
 * 接 Supabase 时加一列 user_id 即可，表结构不用动。
 */
export type LogId = Id;

/** 训练中的一组 */
export interface WorkoutSet {
  exerciseId: ExerciseId;
  /** 次数 */
  reps: number;
  /** 重量 kg；自重动作填 0 */
  weightKg: number;
  /** 自觉强度 1–10，可选；比"练了几组"更能反映真实负荷 */
  rpe?: number | null;
}

export interface WorkoutLog {
  id: LogId;
  /** 训练日，允许补录往日 */
  date: IsoDate;
  /** 训练主题，如"上肢推" */
  sessionName: string;
  sets: WorkoutSet[];
  durationMin: number | null;
  note: string | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  /**
   * 内容版本号，从 1 开始，每次保存 +1；撤销删除恢复的是原版本号。
   *
   * 现在只存不用——没有"查看历史"界面。留着它是为了不把路堵死：
   * 等 M3 接真后端时，`(id, revision)` 就是天然的版本主键，
   * 那时再想补版本历史，缺了这列就只能对旧数据一律按 1 处理，
   * 分不清"从没改过"和"改过但没记录"。
   */
  revision: number;
}

/** 饮食记录：只存 foodId + 克数 + 餐次，宏量营养素由 Food 派生 */
export interface DietLogEntry {
  id: LogId;
  date: IsoDate;
  slot: MealSlot;
  foodId: FoodId;
  grams: number;
  createdAt: IsoDateTime;
}

/**
 * 身体指标：一个日期一条快照。
 * 字段全部可空——只称体重的人不该被迫填体脂。
 */
export interface BodyMetric {
  id: LogId;
  date: IsoDate;
  weightKg: number | null;
  bodyFatPct: number | null;
  waistCm: number | null;
  note: string | null;
  createdAt: IsoDateTime;
  /**
   * 版本号（M2-3 补）：新建为 1，每次保存 +1，撤销删除保持原号。
   * 与 `WorkoutLog.revision` 同一个约定：现在只存不用，M3 接后端时 `(id, revision)` 是版本主键。
   */
  revision: number;
}

/**
 * 计划里的一行：练哪个动作、几组、每组几次。
 *
 * 只存「目标」，不存重量：重量取决于当天状态和器械，预先写死等于逼用户
 * 在开练前先做一次决策。目标组次是计划该管的事，重量留给当场那一次记录。
 */
export interface RoutineItem {
  exerciseId: ExerciseId;
  targetSets: number;
  targetReps: number;
  note: string | null;
}

/**
 * 训练计划（M2-4）：一份可复用的组次模板。
 *
 * 它和 `WorkoutLog` 的关系是「模板 → 一次实例」：开练时按 items 摊平成
 * 组次草稿，但**保存后计划本身不变**——改今天的记录不该反写计划，
 * 否则一次状态差的训练会永久污染模板。
 */
export interface Routine {
  id: LogId;
  name: string;
  note: string | null;
  items: RoutineItem[];
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
  /** 与训练记录同一约定：新建为 1，每次保存 +1，撤销删除保持原号。 */
  revision: number;
}

/**
 * 归一化存储形状：一律 Record<Id, Entity>，不存数组。
 * 理由：按 id 更新是一条赋值；数组要 find + map，改成列表页排序时更容易写错。
 */
export interface JournalStore {
  /** 存储形状版本。M2-5 升到 2（v1 只有 workouts/dietEntries/bodyMetrics，没有 routines）。 */
  version: number;
  workouts: Record<LogId, WorkoutLog>;
  dietEntries: Record<LogId, DietLogEntry>;
  bodyMetrics: Record<LogId, BodyMetric>;
  routines: Record<LogId, Routine>;
}

/** 当前写入的形状版本；导入时也以它为准判断"要不要迁移"。 */
export const JOURNAL_STORE_VERSION = 2;

export const EMPTY_JOURNAL_STORE: JournalStore = {
  version: JOURNAL_STORE_VERSION,
  workouts: {},
  dietEntries: {},
  bodyMetrics: {},
  routines: {},
};

/**
 * 示例数据的 id 前缀。
 *
 * 为什么不放在 mock 里：页面要判断"当前显示的是不是示例"（否则用户会把自己的
 * 记录和示例混为一谈），而页面不许读 mock。但"哪些记录算示例"本质是**数据约定**，
 * 不是 mock 的实现细节——它属于契约层，所以放这里。
 * mock 与 UI 都从 domain 取，谁也不用依赖谁。
 */
export const DEMO_ID_PREFIX = "demo-";

export const isDemoId = (id: string): boolean => id.startsWith(DEMO_ID_PREFIX);

