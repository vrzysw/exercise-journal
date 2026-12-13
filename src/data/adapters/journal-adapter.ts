import type {
  BodyMetric,
  DietLogEntry,
  ExerciseSession,
  JournalStore,
  Routine,
  TrainedExercise,
  WorkoutLog,
} from "@/domain";
import type {
  BodyMetricInput,
  DietEntryInput,
  ImportMergeSummary,
  ImportSummary,
  JournalImportPreview,
  RoutineInput,
  WorkoutInput,
} from "@/data/repositories/journal.local";
import type { CsvKind } from "@/data/storage/journal-transfer";

/**
 * 迁移/导入探测用的轻量清单：只需要「认出这条是什么」的字段。
 * 结构与 `features/journal/migration-guard.ts` 里的 `LabeledBag` 一致（结构兼容即可，
 * 数据层不许反向 import 视图层）。
 */
export interface JournalLabels {
  workouts: readonly { id: string; date: string; sessionName: string }[];
  dietEntries: readonly { id: string; date: string }[];
  bodyMetrics: readonly { id: string; date: string }[];
  routines: readonly { id: string; name: string }[];
}

/**
 * 分页参数（M6-2）。
 *
 * 为什么是 offset 而不是 cursor：列表按「日期倒序 + created_at 倒序」排，
 * 同一天可能有很多条；page 小（默认 50）时 offset 的深翻页代价可以接受，
 * 而 cursor 会把「同日期重复/漏行」的坑带到界面上。等数据量真的上千再谈 keyset。
 */
export interface JournalPageOptions {
  /** 每页条数；调用方必须给上限（适配器不替产品猜）。 */
  limit: number;
  /** 跳过前面多少条，默认 0。 */
  offset?: number;
  /** 只看这个日期（YYYY-MM-DD）及之后；进度页用它取 12 周窗口。 */
  since?: string;
}

/** 只要日期的轻量条目（M6-6b）：`demo` 表示这是示例数据。 */
export interface WorkoutDateEntry {
  date: string;
  demo: boolean;
}

/** 训练历史版本（#13）：`revision` 是「改之前」的那一版号，快照带组次。 */
export interface WorkoutVersion {
  revision: number;
  snapshot: WorkoutLog;
  createdAt: string;
}

/**
 * 日志仓储的**适配器契约**（M3-1）。
 *
 * 为什么要有这一层：现在日志存在 localStorage，M3-2 之后同一份数据要能存到 Supabase。
 * 如果页面直接调 `journal.ts` 里的实现，换后端就得改遍所有组件。
 * 有了契约，页面只认这里的方法，换实现只改 `adapters/index.ts` 的一个工厂。
 *
 * 约定（写实现的人必须守住）：
 * 1. **一律 async** —— 本地实现现在是同步返回也没关系，调用方已经 `await` 了；
 * 2. **写失败要说出来**：能用返回值表达的（布尔 / 三态）就返回，其余抛错，
 *    不要把「没存上」静默吞掉（M0-3 的教训：配额满时静默会导致用户以为记下了）；
 * 3. **不返回内部 store 引用**：`getJournalStore()` 给的是快照，调用方改它不会影响存储；
 * 4. **派生逻辑不进适配器**：`routineToSetDrafts`、`summarizeWorkout` 这类纯计算留在外面，
 *    远程实现不该被迫重写它们。
 */
export interface JournalAdapter {
  /** 首次访问时的示例数据播种；重复调用必须安全 */
  ensureSeeded(): Promise<void>;
  /** 只读快照，用于导出与调试 */
  getJournalStore(): Promise<JournalStore>;
  /**
   * 轻量清单（docs/17 #35）：只取「认得出这条是什么」的几个字段。
   *
   * 迁移卡片的「逐条比过」只需要 id；「会没掉的那几条」还需要一处人话标签
   * （训练要日期+主题、体重只要日期、计划要名字）。这些字段加起来不到整条记录的一成，
   * 却让云端每次探测都要下载四张全量表——以前就是那么干的。
   */
  listJournalLabels(): Promise<JournalLabels>;

  // ── 训练记录 ──────────────────────────────────────────────
  /** 全量（导出/合并/首页统计用）；列表页请用 `listWorkoutsPage`。 */
  listWorkouts(): Promise<readonly WorkoutLog[]>;
  /** 分页读（M6-2）：按日期倒序，`since` 过滤，`limit` 必填。 */
  listWorkoutsPage(options: JournalPageOptions): Promise<readonly WorkoutLog[]>;
  /**
   * 只要日期（M6-6b）：进度页数「次训练 / 12 周频率」时不该把整本训练（含组次）拉下来。
   * `demo` 只在本机模式可能出现；云端导入时示例记录已被剔除。
   */
  listWorkoutDates(): Promise<readonly WorkoutDateEntry[]>;
  /**
   * 历史版本（#13，2026-12-13）：每次编辑保存前由 `save_workout` 存一份旧快照。
   * 本机模式没有历史表 → 返回空数组；详情页只读展示「第 N 版」。
   */
  listWorkoutHistory(workoutId: string): Promise<readonly WorkoutVersion[]>;
  getWorkoutById(id: string): Promise<WorkoutLog | null>;
  createWorkout(input: WorkoutInput): Promise<WorkoutLog>;
  updateWorkout(id: string, input: WorkoutInput): Promise<WorkoutLog | null>;
  deleteWorkout(id: string): Promise<boolean>;
  restoreWorkout(log: WorkoutLog): Promise<"restored" | "conflict" | "failed">;

  /**
   * 某个动作的历史会话（M6-6）。
   *
   * 为什么不让页面自己 `listWorkouts()` 再算：一条动作的历史要看**全部**训练，
   * 云端把全表拉下来在手机上就是几百 KB。聚合放数据库（`exercise_records` RPC），
   * 返回的字段与 `domain/progress.ts` 的 `ExerciseSession` 一一对应；
   * 本机实现仍走同一份纯函数，口径不会漂。
   */
  listExerciseRecords(exerciseId: string, options?: { today?: string }): Promise<readonly ExerciseSession[]>;
  /** 练过的动作汇总（M6-6）：进度页表格一次取完，语义同 `listTrainedExercises`。 */
  listExerciseSummary(options?: { today?: string }): Promise<readonly TrainedExercise[]>;

  // ── 身体指标 ──────────────────────────────────────────────
  listBodyMetrics(): Promise<readonly BodyMetric[]>;
  createBodyMetric(input: BodyMetricInput): Promise<BodyMetric>;
  updateBodyMetric(id: string, input: BodyMetricInput): Promise<BodyMetric | null>;
  deleteBodyMetric(id: string): Promise<boolean>;
  restoreBodyMetric(metric: BodyMetric): Promise<"restored" | "conflict" | "failed">;

  // ── 饮食条目 ──────────────────────────────────────────────
  listDietEntries(): Promise<readonly DietLogEntry[]>;
  /** 分页读（M6-2），语义同 `listWorkoutsPage`。 */
  listDietEntriesPage(options: JournalPageOptions): Promise<readonly DietLogEntry[]>;
  createDietEntry(input: DietEntryInput): Promise<DietLogEntry>;
  deleteDietEntry(id: string): Promise<boolean>;
  restoreDietEntry(entry: DietLogEntry): Promise<"restored" | "conflict" | "failed">;

  // ── 训练计划 ──────────────────────────────────────────────
  listRoutines(): Promise<readonly Routine[]>;
  getRoutineById(id: string): Promise<Routine | null>;
  createRoutine(input: RoutineInput): Promise<Routine>;
  updateRoutine(id: string, input: RoutineInput): Promise<Routine | null>;
  deleteRoutine(id: string): Promise<boolean>;
  restoreRoutine(routine: Routine): Promise<"restored" | "conflict" | "failed">;

  // ── 清空与搬家 ────────────────────────────────────────────
  clearJournal(): Promise<void>;
  previewJournalImport(text: string): Promise<JournalImportPreview>;
  /**
   * 合并导入（docs/17 #14）：只把文件里有、本机没有的加进来；同 id 用文件里那份。
   * 与 `importJournalText`（覆盖式）是一对：界面上是一个单选，不是一个隐藏开关。
   */
  mergeJournalText(text: string): Promise<ImportMergeSummary>;
  importJournalText(text: string): Promise<ImportSummary>;
  exportJournalText(exportedAt?: string): Promise<string>;
  exportJournalCsv(kind: CsvKind): Promise<string>;
  getLegacyBackupInfo(): Promise<{ exists: boolean; at: string | null; expiresAt: string | null }>;
}
