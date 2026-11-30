import type {
  BodyMetric,
  DietLogEntry,
  JournalStore,
  Routine,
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
 * 日志仓储的**适配器契约**（M3-1）。
 *
 * 为什么要有这一层：现在日志存在 localStorage，M3-2 之后同一份数据要能存到 Supabase。
 * 如果页面直接调 `journal.ts` 里的实现，换后端就得改遍所有组件。
 * 有了契约，页面只认这里的 29 个方法，换实现只改 `adapters/index.ts` 的一个工厂。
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

  // ── 训练记录 ──────────────────────────────────────────────
  listWorkouts(): Promise<readonly WorkoutLog[]>;
  getWorkoutById(id: string): Promise<WorkoutLog | null>;
  createWorkout(input: WorkoutInput): Promise<WorkoutLog>;
  updateWorkout(id: string, input: WorkoutInput): Promise<WorkoutLog | null>;
  deleteWorkout(id: string): Promise<boolean>;
  restoreWorkout(log: WorkoutLog): Promise<"restored" | "conflict" | "failed">;

  // ── 身体指标 ──────────────────────────────────────────────
  listBodyMetrics(): Promise<readonly BodyMetric[]>;
  createBodyMetric(input: BodyMetricInput): Promise<BodyMetric>;
  updateBodyMetric(id: string, input: BodyMetricInput): Promise<BodyMetric | null>;
  deleteBodyMetric(id: string): Promise<boolean>;
  restoreBodyMetric(metric: BodyMetric): Promise<"restored" | "conflict" | "failed">;

  // ── 饮食条目 ──────────────────────────────────────────────
  listDietEntries(): Promise<readonly DietLogEntry[]>;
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
