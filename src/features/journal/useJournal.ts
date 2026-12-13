"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type {
  BodyMetric,
  DietLogEntry,
  ExerciseSession,
  TrainedExercise,
  WorkoutLog,
} from "@/domain";
import { isDemoId } from "@/domain";
import { isRemoteJournal } from "@/data/adapters";
import type { WorkoutDateEntry, WorkoutVersion } from "@/data/adapters";
import {
  ensureSeeded,
  listBodyMetrics,
  listDietEntries,
  listDietEntriesPage,
  listExerciseRecords,
  listExerciseSummary,
  listWorkoutDates,
  listWorkoutHistory,
  listWorkouts,
  listWorkoutsPage,
} from "@/data/repositories";
import { getJournalModeState, subscribeJournalMode } from "@/features/account";
import { todayIso } from "./Parts";

/**
 * 日志数据的读取钩子。
 *
 * 为什么必须有它：localStorage 只有浏览器有，服务端渲染阶段读不到，
 * 所以日志页不能是 Server Component 直接 await 仓储——那会在构建期拿空数据，
 * 客户端也不刷新。这里的做法是：服务端渲染骨架，客户端挂载后再读。
 *
 * 代价：首屏有一次短暂空白（loading）。原型阶段可以接受；
 * 将来上真后端时把数据放进 Server Component 或 RSC + cache 更合适。
 *
 * ⚠️ 必须等「日志模式确认」之后再读（2026-11-30 云端 e2e 抓到的真 bug）：
 * `initJournalMode()` 是异步的（动态 import + `getSession()`），而这里的 `useEffect`
 * 一挂载就跑，谁先完成不确定。抢在前面那次读会用**默认的本机适配器**，结果是
 * 「页头已经显示邮箱（云端模式），列表里却是三条本机示例训练」，而且切到云端之后
 * 没有任何东西触发重读。于是：① 没有 ready 就不读；② 模式变了重读一次。
 */

/** 订阅「日志模式」：数据源换了，读出来的东西就该跟着换。 */
function useJournalModeGate(): { ready: boolean; mode: string } {
  const state = useSyncExternalStore(subscribeJournalMode, getJournalModeState, getJournalModeState);
  return { ready: state.ready, mode: state.mode };
}

/**
 * 播种示例数据只在**本机模式**做。
 *
 * 云端模式下播种等于往 localStorage 塞三条 demo- 训练：列表读云端所以看不见，
 * 但概览页的「当前含示例数据」角标与「清空全部日志」还挂在那儿，用户会以为云端有这些记录。
 */
async function seedIfLocal(): Promise<void> {
  if (isRemoteJournal()) return;
  await ensureSeeded();
}

export function useWorkouts() {
  const [items, setItems] = useState<readonly WorkoutLog[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  const reload = useCallback(async () => {
    setLoading(true);
    await seedIfLocal();
    setItems(await listWorkouts());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void reload();
  }, [ready, mode, reload]);

  return { items, loading, reload };
}

/** 列表页默认一页 50 条（M6-2）。为什么是 50：一屏最多十几行，50 条够翻三四屏，
 *  又一次请求不至于把几百条组次全拖下来；数字写在一处，e2e 与文档都引用它。 */
export const JOURNAL_PAGE_SIZE = 50;

/**
 * 把新一页并进已加载的列表：按 id 去重。
 *
 * 为什么需要去重：offset 翻页在「翻页期间另一台设备刚写过一条」时会重复一条，
 * 去重比假装分页绝对一致便宜得多（真要做到严格一致得上 cursor/keyset）。
 */
function mergeById<T extends { id: string }>(prev: readonly T[], next: readonly T[]): T[] {
  const seen = new Set(prev.map((item) => item.id));
  return [...prev, ...next.filter((item) => !seen.has(item.id))];
}

/** 分页版训练列表（M6-2）：先取第一页，点「加载更多」再追加。 */
export function usePagedWorkouts(pageSize = JOURNAL_PAGE_SIZE) {
  const [items, setItems] = useState<readonly WorkoutLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const { ready, mode } = useJournalModeGate();

  const reload = useCallback(async () => {
    setLoading(true);
    await seedIfLocal();
    const page = await listWorkoutsPage({ limit: pageSize });
    setItems(page);
    setHasMore(page.length === pageSize);
    setLoading(false);
  }, [pageSize]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);
    await seedIfLocal();
    const page = await listWorkoutsPage({ limit: pageSize, offset: items.length });
    setItems((prev) => mergeById(prev, page));
    setHasMore(page.length === pageSize);
    setLoadingMore(false);
  }, [hasMore, items.length, loading, loadingMore, pageSize]);

  useEffect(() => {
    if (!ready) return;
    void reload();
  }, [ready, mode, reload]);

  return { items, loading, loadingMore, hasMore, reload, loadMore };
}

/** 分页版饮食列表（M6-2），语义同 `usePagedWorkouts`。 */
export function usePagedDietEntries(pageSize = JOURNAL_PAGE_SIZE) {
  const [items, setItems] = useState<readonly DietLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const { ready, mode } = useJournalModeGate();

  const reload = useCallback(async () => {
    setLoading(true);
    await seedIfLocal();
    const page = await listDietEntriesPage({ limit: pageSize });
    setItems(page);
    setHasMore(page.length === pageSize);
    setLoading(false);
  }, [pageSize]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);
    await seedIfLocal();
    const page = await listDietEntriesPage({ limit: pageSize, offset: items.length });
    setItems((prev) => mergeById(prev, page));
    setHasMore(page.length === pageSize);
    setLoadingMore(false);
  }, [hasMore, items.length, loading, loadingMore, pageSize]);

  useEffect(() => {
    if (!ready) return;
    void reload();
  }, [ready, mode, reload]);

  return { items, loading, loadingMore, hasMore, reload, loadMore };
}

export function useBodyMetrics() {
  const [items, setItems] = useState<readonly BodyMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  const reload = useCallback(async () => {
    setLoading(true);
    await seedIfLocal();
    setItems(await listBodyMetrics());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void reload();
  }, [ready, mode, reload]);

  return { items, loading, reload };
}

export function useDietEntries() {
  const [items, setItems] = useState<readonly DietLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  const reload = useCallback(async () => {
    setLoading(true);
    await seedIfLocal();
    setItems(await listDietEntries());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void reload();
  }, [ready, mode, reload]);

  return { items, loading, reload };
}

/**
 * 只读、**不播种**的训练记录。
 *
 * 为什么要单独一个：`useWorkouts` 会先 `ensureSeeded()`——在日志页那是应该的，
 * 但动作详情页属于知识库，用户只是来查一个动作怎么做，不该顺手往 localStorage 里
 * 塞三条示例训练。查资料留下数据，是那种「用着用着就被污染」的小毛病。
 *
 * 同样要等模式确认：否则云端模式下打开动作详情，读的是本机那份（通常是空的）。
 */
export function useStoredWorkouts() {
  const [items, setItems] = useState<readonly WorkoutLog[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true);
    void (async () => {
      const next = await listWorkouts();
      if (!alive) return;
      setItems(next);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [ready, mode]);

  return { items, loading };
}

/**
 * 单个动作的历史（M6-6）：云端走 `exercise_records` 聚合 RPC，
 * 本机走同一份域函数，界面只认 `ExerciseSession[]`。
 *
 * 为什么不再拿 `useStoredWorkouts()` 自己算：一条动作的历史要看**全部**训练，
 * 云端那等于每次打开动作详情都下载整本日志；聚合在数据库里算，返回十几行。
 *
 * `demoCount` 只给空状态的那句「示例里出现过 N 次」用；示例数据只存在于本机模式，
 * 云端不查（那段文案在云端也用不上）。
 */
export function useExerciseRecords(exerciseId: string) {
  const [items, setItems] = useState<readonly ExerciseSession[]>([]);
  const [demoCount, setDemoCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true);
    void (async () => {
      const today = todayIso();
      const history = await listExerciseRecords(exerciseId, { today });
      let demo = 0;
      if (!isRemoteJournal()) {
        const workouts = await listWorkouts();
        demo = workouts.filter(
          (workout) =>
            isDemoId(workout.id) &&
            workout.sets.some((set) => set.exerciseId === exerciseId && set.reps > 0),
        ).length;
      }
      if (!alive) return;
      setItems(history);
      setDemoCount(demo);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [ready, mode, exerciseId]);

  return { items, demoCount, loading };
}

/**
 * 只要训练日期（M6-6b）。
 *
 * 进度页的「次训练 / 最近 12 周频率」只需要日期，过去却走 `useWorkouts()`：
 * 云端那是一次几百 KB 的嵌套查询（训练 + 全部组次），只为了数日期。
 * 现在只取 `id,date` 两列——1000 条训练也就几十 KB。
 */
export function useWorkoutDates() {
  const [items, setItems] = useState<readonly WorkoutDateEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true);
    void (async () => {
      await seedIfLocal();
      const next = await listWorkoutDates();
      if (!alive) return;
      setItems(next);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [ready, mode]);

  return { items, loading };
}

/** 练过的动作汇总（M6-6b）：进度表一次取完，不再 `listTrainedExercises(全部训练)`。 */
export function useExerciseSummary() {
  const [items, setItems] = useState<readonly TrainedExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true);
    void (async () => {
      const next = await listExerciseSummary({ today: todayIso() });
      if (!alive) return;
      setItems(next);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [ready, mode]);

  return { items, loading };
}

/** 历史版本（#13）：本机模式返回空数组，详情页据此不渲染这一节。 */
export function useWorkoutHistory(workoutId: string) {
  const [items, setItems] = useState<readonly WorkoutVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true);
    void (async () => {
      const next = await listWorkoutHistory(workoutId);
      if (!alive) return;
      setItems(next);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [ready, mode, workoutId]);

  return { items, loading };
}
