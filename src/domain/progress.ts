import type { IsoDate } from "./common";
import type { ExerciseId } from "./exercise";
import type { IsoDateTime } from "./common";
import { isDemoId } from "./journal";
import type { LogId, WorkoutLog, WorkoutSet } from "./journal";

/**
 * 训练进度（M4-6）：从「已经记下来的组次」里算出个人纪录与走势。
 *
 * 为什么单独成模块而不是塞进页面：
 * 这些是纯算术，没有 IO、没有 React，可以拿一堆刁钻的日志（自重、0 次、重复重量、
 * 同一天两练）直接测；放在组件里就只能靠点页面来验，注释里的每条口径都会慢慢失真。
 *
 * 三条口径先说清（它们决定了数字为什么长这样）：
 *   1. **容量 volume = 重量 × 次数**，自重动作重量填 0 → 容量恒为 0。
 *      所以自重动作不能比容量，只能比「单组次数」。这不是缺陷，是重量的定义。
 *   2. **次数 ≤ 0 的组不算数**：记错/手滑留下的 0 次组会把平均值往下拽，
 *      而它并不是「练了一组」。整组丢掉比修正它安全（修正等于替用户编数据）。
 *   3. **并列纪录取更早的那一天**：PR 的语义是「第一次做到」，不是「最近一次做到」。
 */

/** 单组容量：重量 × 次数。任一为非正数都记 0（自重、空杆、0 次）。 */
export function setVolume(weightKg: number, reps: number): number {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps)) return 0;
  if (weightKg <= 0 || reps <= 0) return 0;
  return weightKg * reps;
}

/**
 * Epley 公式估算 1RM：`w × (1 + reps / 30)`。
 *
 * 只在 1–12 次区间给值：次数再多，估算误差会大到没有参考价值，
 * 与其给个看起来精确的数字，不如给 null 让界面显示「—」。
 * 另：自重动作（重量 0）也给 null——没有重量就没有 1RM 这回事。
 */
export function estimateOneRm(weightKg: number, reps: number): number | null {
  if (!Number.isFinite(weightKg) || !Number.isFinite(reps)) return null;
  if (weightKg <= 0 || reps < 1 || reps > 12) return null;
  // Epley 在 r=1 时会给 1.033w，这在定义上说不通：单次极限就是举起来的那个重量。
  // 所以 1 次直接返回原重量，其余按公式——这是所有实现都会打的那个补丁。
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

/** 一次训练里，某一个动作的汇总 */
export interface ExerciseSession {
  workoutId: LogId;
  date: IsoDate;
  createdAt: IsoDateTime;
  /** 有效组数（次数 > 0 的组） */
  setCount: number;
  /** 总次数 */
  reps: number;
  /** 总容量（自重动作恒为 0） */
  volumeKg: number;
  /** 负重最大的一组的重量；全自重时为 0 */
  topSetKg: number;
  /** 负重最大的那一组做了多少次（PR 卡片上「80 kg × 5」的那个 5） */
  topSetReps: number;
  /** 最佳单组容量 */
  bestSetVolumeKg: number;
  /** 单组最多做了多少次 */
  maxReps: number;
  /** 这一练里最好的 1RM 估算（没有负重或次数超区间时为 null） */
  estimatedOneRmKg: number | null;
}

/** 一组数据算不算数（次数正整数、重量有限非负）——单动作与全动作共用同一套规则 */
function isCountableSet(set: WorkoutSet): boolean {
  return (
    Number.isInteger(set.reps) &&
    set.reps > 0 &&
    typeof set.weightKg === "number" &&
    Number.isFinite(set.weightKg) &&
    set.weightKg >= 0
  );
}

/** 把一个动作在某次训练里的所有组抽出来（过滤掉不算数的组） */
function countableSets(workout: WorkoutLog, exerciseId: ExerciseId): WorkoutSet[] {
  return workout.sets.filter((s) => isCountableSet(s) && s.exerciseId === exerciseId);
}

/** 一次训练里所有算数的组（不带动作过滤） */
function countableSetsOfAll(workout: WorkoutLog): WorkoutSet[] {
  return workout.sets.filter(isCountableSet);
}

/**
 * 单个动作的完整历史，按日期升序（同一天两次训练按 createdAt 排）。
 * 没有任何有效组时返回空数组——调用方据此显示空态，而不是显示一排 0。
 */
/** 统计口径的可选项：`today` 给定时，未来日期的训练不计入（docs/17 #34） */
export interface HistoryOptions {
  /**
   * 今天（本地日期）。给了就按「未来日期不算已经发生的事」处理：
   * 计划里排到下周的训练被误记成已完成时，不该立刻冒出一个 PR。
   * 不给则不过滤（纯函数不该自己去猜"今天"，那会让单测随着日历变红）。
   */
  today?: IsoDate;
}

export function buildExerciseHistory(
  workouts: readonly WorkoutLog[],
  exerciseId: ExerciseId,
  options?: HistoryOptions,
): ExerciseSession[] {
  const sessions: ExerciseSession[] = [];
  const today = options?.today;

  for (const workout of workouts) {
    // 示例数据（demo- 前缀）不进任何统计。这条口径放在域层而不是各个组件里：
    // 组件会漏、导出/分享/未来页面会各写一遍，而「80 kg 是示例」算成 PR 是用户会当真的错。
    if (isDemoId(workout.id)) continue;
    if (today && workout.date > today) continue;
    const sets = countableSets(workout, exerciseId);
    if (sets.length === 0) continue;

    let reps = 0;
    let volumeKg = 0;
    let topSetKg = 0;
    let topSetReps = 0;
    let bestSetVolumeKg = 0;
    let maxReps = 0;
    let estimatedOneRmKg: number | null = null;

    for (const set of sets) {
      const weight = set.weightKg;
      reps += set.reps;
      const volume = setVolume(weight, set.reps);
      volumeKg += volume;
      if (weight > topSetKg) {
        topSetKg = weight;
        topSetReps = set.reps;
      }
      if (volume > bestSetVolumeKg) bestSetVolumeKg = volume;
      if (set.reps > maxReps) maxReps = set.reps;
      const oneRm = estimateOneRm(weight, set.reps);
      if (oneRm != null && (estimatedOneRmKg == null || oneRm > estimatedOneRmKg)) {
        estimatedOneRmKg = oneRm;
      }
    }

    sessions.push({
      workoutId: workout.id,
      date: workout.date,
      createdAt: workout.createdAt,
      setCount: sets.length,
      reps,
      volumeKg,
      topSetKg,
      topSetReps,
      bestSetVolumeKg,
      maxReps,
      // 存**原始值**，不在域层四舍五入：0.5 刻度只属于显示。
      // 曾经在这里 Math.round(x*2)/2，结果 82.5×6=99.00 与 85×5=99.17 都被舍成 99.0，
      // 比较时被当成并列，「并列取更早」于是报出更早那天的日期，用户看到的是「没进步」。
      estimatedOneRmKg,
    });
  }

  return sortSessions(sessions);
}

/** 同一个动作的训练先后：先按训练日，再按「当天几点练的」，最后用 id 兜底 */
export function compareSessions(a: ExerciseSession, b: ExerciseSession): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  // createdAt 是 ISO 8601 带时区的时间戳：比字符串会在「+08:00」与「Z」混用时排错，
  // 因为字典序比的是钟面文字而不是时刻。解析失败才退回字符串比较。
  const ta = Date.parse(a.createdAt);
  const tb = Date.parse(b.createdAt);
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta < tb ? -1 : 1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.workoutId < b.workoutId ? -1 : a.workoutId > b.workoutId ? 1 : 0;
}

function sortSessions(sessions: ExerciseSession[]): ExerciseSession[] {
  return sessions.sort(compareSessions);
}

export interface RecordEntry<T> {
  value: T;
  date: IsoDate;
}

export interface PersonalRecords {
  /** 单组最大重量；全自重记录时是 null（不是 0） */
  maxWeight: RecordEntry<number> | null;
  /** 创下最大重量那一组的次数 */
  maxWeightReps: number | null;
  /** 最佳单组容量 */
  bestSetVolume: RecordEntry<number> | null;
  /** 单次训练最佳总容量 */
  bestSessionVolume: RecordEntry<number> | null;
  /** 单组最多次数（自重动作唯一能比的数） */
  maxReps: RecordEntry<number> | null;
  /** 1RM 估算峰值 */
  bestOneRm: RecordEntry<number> | null;
  sessions: number;
  setCount: number;
  reps: number;
  volumeKg: number;
  firstDate: IsoDate | null;
  lastDate: IsoDate | null;
}

/**
 * 从历史里挑出纪录。
 *
 * **不依赖调用方排序**：内部先按 `compareSessions` 排一遍副本，再顺序扫。
 * 这样「只在严格更大时替换」才等价于「并列取更早」——(历史上这里是隐含约定，
 * 而它是公开函数，导出/分享/图表都能传进倒序数组，顺序一变就会静默取错日期。）
 */
export function computePersonalRecords(history: readonly ExerciseSession[]): PersonalRecords {
  const empty: PersonalRecords = {
    maxWeight: null,
    maxWeightReps: null,
    bestSetVolume: null,
    bestSessionVolume: null,
    maxReps: null,
    bestOneRm: null,
    sessions: 0,
    setCount: 0,
    reps: 0,
    volumeKg: 0,
    firstDate: null,
    lastDate: null,
  };
  if (history.length === 0) return empty;

  let maxWeight: RecordEntry<number> | null = null;
  let maxWeightReps: number | null = null;
  let bestSetVolume: RecordEntry<number> | null = null;
  let bestSessionVolume: RecordEntry<number> | null = null;
  let maxReps: RecordEntry<number> | null = null;
  let bestOneRm: RecordEntry<number> | null = null;
  let setCount = 0;
  let reps = 0;
  let volumeKg = 0;

  const ordered = sortSessions([...history]);

  for (const session of ordered) {
    setCount += session.setCount;
    reps += session.reps;
    volumeKg += session.volumeKg;

    // topSetKg > 0 才算「举起过重量」；0 是自重的占位值，不进纪录
    if (session.topSetKg > 0 && (maxWeight == null || session.topSetKg > maxWeight.value)) {
      maxWeight = { value: session.topSetKg, date: session.date };
      maxWeightReps = session.topSetReps;
    }
    if (
      session.bestSetVolumeKg > 0 &&
      (bestSetVolume == null || session.bestSetVolumeKg > bestSetVolume.value)
    ) {
      bestSetVolume = { value: session.bestSetVolumeKg, date: session.date };
    }
    if (
      session.volumeKg > 0 &&
      (bestSessionVolume == null || session.volumeKg > bestSessionVolume.value)
    ) {
      bestSessionVolume = { value: session.volumeKg, date: session.date };
    }
    if (session.maxReps > 0 && (maxReps == null || session.maxReps > maxReps.value)) {
      maxReps = { value: session.maxReps, date: session.date };
    }
    if (
      session.estimatedOneRmKg != null &&
      (bestOneRm == null || session.estimatedOneRmKg > bestOneRm.value)
    ) {
      bestOneRm = { value: session.estimatedOneRmKg, date: session.date };
    }
  }

  return {
    maxWeight,
    maxWeightReps,
    bestSetVolume,
    bestSessionVolume,
    maxReps,
    bestOneRm,
    sessions: ordered.length,
    setCount,
    reps,
    // 不做舍入：格子里的「1.3 + 1.3 = 3」那种对不平，就是这么来的。精度交给显示层一次成型。
    volumeKg,
    firstDate: ordered[0]?.date ?? null,
    lastDate: ordered[ordered.length - 1]?.date ?? null,
  };
}

/** 进度页一行：练过的动作 + 它的关键读数 */
export interface TrainedExercise {
  exerciseId: ExerciseId;
  sessions: number;
  setCount: number;
  volumeKg: number;
  topSetKg: number;
  maxReps: number;
  lastDate: IsoDate;
}

/**
 * 练过哪些动作（按最近一次训练倒序）。
 * 只返回「有有效组」的动作——空动作不该出现在进度页里。
 */
export function listTrainedExercises(
  workouts: readonly WorkoutLog[],
  options?: HistoryOptions,
): TrainedExercise[] {
  const byExercise = new Map<ExerciseId, TrainedExercise>();
  const today = options?.today;
  /** 每次训练里一个动作只算一次「练了几次」，用 id 去重 */
  const seen = new Set<string>();

  for (const workout of workouts) {
    if (isDemoId(workout.id)) continue;
    if (today && workout.date > today) continue;
    for (const set of countableSetsOfAll(workout)) {
      const weight = set.weightKg;
      const key = `${workout.id}::${set.exerciseId}`;
      const firstInSession = !seen.has(key);
      if (firstInSession) seen.add(key);

      const current = byExercise.get(set.exerciseId);
      if (!current) {
        byExercise.set(set.exerciseId, {
          exerciseId: set.exerciseId,
          sessions: 1,
          setCount: 1,
          volumeKg: setVolume(weight, set.reps),
          topSetKg: weight > 0 ? weight : 0,
          maxReps: set.reps,
          lastDate: workout.date,
        });
        continue;
      }
      if (firstInSession) current.sessions += 1;
      current.setCount += 1;
      current.volumeKg += setVolume(weight, set.reps);
      if (weight > current.topSetKg) current.topSetKg = weight;
      if (set.reps > current.maxReps) current.maxReps = set.reps;
      if (workout.date > current.lastDate) current.lastDate = workout.date;
    }
  }

  // 不舍入：行与总计要在同一种精度上，否则「1.3 + 1.3 = 3」这种对不平会出现在页面上
  return [...byExercise.values()].sort((a, b) => {
    if (a.lastDate !== b.lastDate) return a.lastDate < b.lastDate ? 1 : -1;
    return a.exerciseId < b.exerciseId ? 1 : -1;
  });
}

/**
 * 「最近这一次，破了哪几项纪录」（docs/17 #33）。
 *
 * 为什么要在域层：界面上那张「你的记录」卡片只显示历史最好值，
 * 用户看到 85 kg 并不知道**这次**是不是新高。破纪录的判断需要「除这次之外的最好值」，
 * 这是纯算术，放在组件里没人能穷举边界（同值不算破、首次训练不算破、自重动作没有重量纪录）。
 *
 * 三条口径：
 *   1. **严格大于才算破**：85 → 85 是「保持」，不是「刷新」。
 *   2. **第一次训练不算破**：没有"之前"就没有纪录可破（否则每个人第一次都满屏新纪录）。
 *   3. 自重动作（`topSetKg === 0`）只有次数与单组容量两项，没有重量与 1RM。
 */
export interface SessionRecordFlags {
  /** 是否刷新最大重量 */
  maxWeight: boolean;
  /** 是否刷新最佳单组容量 */
  bestSetVolume: boolean;
  /** 是否刷新单组最多次数 */
  maxReps: boolean;
  /** 是否刷新 1RM 估算 */
  bestOneRm: boolean;
}

export function describeSessionRecords(history: readonly ExerciseSession[]): SessionRecordFlags {
  const none: SessionRecordFlags = {
    maxWeight: false,
    bestSetVolume: false,
    maxReps: false,
    bestOneRm: false,
  };
  if (history.length < 2) return none;

  const ordered = sortSessions([...history]);
  const last = ordered[ordered.length - 1];
  const previous = ordered.slice(0, -1);

  let prevWeight = 0;
  let prevSetVolume = 0;
  let prevReps = 0;
  let prevOneRm = 0;
  for (const session of previous) {
    if (session.topSetKg > prevWeight) prevWeight = session.topSetKg;
    if (session.bestSetVolumeKg > prevSetVolume) prevSetVolume = session.bestSetVolumeKg;
    if (session.maxReps > prevReps) prevReps = session.maxReps;
    if (session.estimatedOneRmKg != null && session.estimatedOneRmKg > prevOneRm) {
      prevOneRm = session.estimatedOneRmKg;
    }
  }

  return {
    maxWeight: last.topSetKg > 0 && last.topSetKg > prevWeight,
    bestSetVolume: last.bestSetVolumeKg > prevSetVolume,
    maxReps: last.maxReps > prevReps,
    bestOneRm: last.estimatedOneRmKg != null && last.estimatedOneRmKg > prevOneRm,
  };
}

/* -------------------------------------------------------------------------
 * 相对力量（docs/17 #32）
 *
 * 「卧推 85 kg 和深蹲 120 kg 谁更强」这个问题，绝对重量答不了：
 * 两者量级本来就不同。可比的只有**相对自己的体重**——85 ÷ 70 = 1.21×BW。
 *
 * 两条口径（都必须写死在域层，不能让每个页面各猜一套）：
 *   1. **用哪天的体重**：取「那次训练当天或之前最近的一条体重」。
 *      同一天有记录就用当天的；没有就往前找，**不用后面的**（那会把未来信息泄漏到过去）。
 *   2. **过期就算没有**：那条体重距训练超过 30 天，就不拿它算倍数。
 *      体重一周记一次、训练每次都记，两个频率差一个量级；
 *      拿三个月前的体重去算今天的相对力量，是**假精确**。
 * ---------------------------------------------------------------------- */

/** 体重过期阈值（天）：超过它就把比值判成 null，而不是硬算 */
export const BODY_WEIGHT_STALE_DAYS = 30;

export interface BodyWeightSample {
  date: IsoDate;
  weightKg: number;
}

export interface RelativeStrengthRow {
  exerciseId: ExerciseId;
  /** 该动作的单组最大重量 */
  topSetKg: number;
  /** 用来比的那条体重 */
  bodyWeightKg: number;
  /** 那条体重的日期 */
  bodyWeightDate: IsoDate;
  /** 那条体重距训练多少天（0 = 同一天） */
  bodyWeightAgeDays: number;
  /** 倍数（已四舍五入到 0.01）；体重缺失或过期时为 null */
  ratio: number | null;
  /** 为什么算不出比值（`ratio === null` 时才非空） */
  missingReason: "no-body-weight" | "stale-body-weight" | "bodyweight-exercise" | null;
}

function daysBetween(fromIso: IsoDate, toIso: IsoDate): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return Number.NaN;
  return Math.round((to - from) / 86_400_000);
}

/** 取「那天或之前最近的一条体重」；没有就返回 null。 */
export function bodyWeightOn(samples: readonly BodyWeightSample[], date: IsoDate): BodyWeightSample | null {
  let best: BodyWeightSample | null = null;
  for (const sample of samples) {
    if (!Number.isFinite(sample.weightKg) || sample.weightKg <= 0) continue;
    if (sample.date > date) continue;
    if (best === null || sample.date > best.date) best = sample;
  }
  return best;
}

/**
 * 每个练过的动作一行：单组最大 + 采用的体重 + 相对倍数。
 * 倍数算不出来的行**保留**（`ratio: null` + 原因），因为「没体重所以比不了」
 * 本身就是需要告诉用户的信息，直接筛掉会让人以为这个动作没练过。
 */
export function listRelativeStrength(
  workouts: readonly WorkoutLog[],
  bodyWeights: readonly BodyWeightSample[],
  options?: HistoryOptions,
): RelativeStrengthRow[] {
  return relativeStrengthFromSummary(listTrainedExercises(workouts, options), bodyWeights);
}

/**
 * M6-6b：从「练过的动作汇总」算相对力量。
 *
 * 云端不必为了这张表把全部训练和组次拉下来——汇总行里已经有 `topSetKg` 与
 * `lastDate`，缺的只是体重；下面这段与 `listRelativeStrength` 是同一份代码，
 * 两条路径的口径不会分叉。
 */
export function relativeStrengthFromSummary(
  trained: readonly TrainedExercise[],
  bodyWeights: readonly BodyWeightSample[],
): RelativeStrengthRow[] {
  const rows: RelativeStrengthRow[] = [];

  for (const item of trained) {
    if (item.topSetKg <= 0) {
      rows.push({
        exerciseId: item.exerciseId,
        topSetKg: 0,
        bodyWeightKg: 0,
        bodyWeightDate: item.lastDate,
        bodyWeightAgeDays: 0,
        ratio: null,
        missingReason: "bodyweight-exercise",
      });
      continue;
    }

    // 用「最近一次做这个动作」那天去找体重：那天的力量水平与体重最相关
    const sample = bodyWeightOn(bodyWeights, item.lastDate);
    if (!sample) {
      rows.push({
        exerciseId: item.exerciseId,
        topSetKg: item.topSetKg,
        bodyWeightKg: 0,
        bodyWeightDate: item.lastDate,
        bodyWeightAgeDays: 0,
        ratio: null,
        missingReason: "no-body-weight",
      });
      continue;
    }

    const age = daysBetween(sample.date, item.lastDate);
    const stale = !Number.isFinite(age) || age > BODY_WEIGHT_STALE_DAYS;
    rows.push({
      exerciseId: item.exerciseId,
      topSetKg: item.topSetKg,
      bodyWeightKg: sample.weightKg,
      bodyWeightDate: sample.date,
      bodyWeightAgeDays: Number.isFinite(age) ? Math.max(0, age) : 0,
      ratio: stale ? null : Math.round((item.topSetKg / sample.weightKg) * 100) / 100,
      missingReason: stale ? "stale-body-weight" : null,
    });
  }

  // 能比的按倍数倒序排前面；算不出的按动作 id 稳定排在后面
  return rows.sort((a, b) => {
    if (a.ratio !== null && b.ratio !== null) return b.ratio - a.ratio;
    if (a.ratio !== null) return -1;
    if (b.ratio !== null) return 1;
    return a.exerciseId < b.exerciseId ? -1 : 1;
  });
}
