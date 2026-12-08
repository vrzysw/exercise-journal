"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import {
  deleteRoutine,
  listExercises,
  listRoutines,
  restoreRoutine,
} from "@/data/repositories";
import type { Exercise, Routine } from "@/domain";
import { EmptyState, SectionTitle, formatDate } from "./Parts";
import { UndoBanner } from "./UndoBanner";
import { useUndoWindow } from "./use-undo";
import { useSyncExternalStore } from "react";
import { getJournalModeState, subscribeJournalMode } from "@/features/account";

/**
 * 计划列表。
 *
 * 「开练」不是把计划展开在这里看一眼，而是直接跳去录入表单并预填——
 * 计划的价值在于省掉"今天练什么"的那次决策，点开再复制一遍就白省了。
 */
export function RoutinesPanel() {
  const [routines, setRoutines] = useState<readonly Routine[] | null>(null);
  const [exercises, setExercises] = useState<ReadonlyMap<string, Exercise>>(new Map());
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Routine | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const undo = useUndoWindow();
  // 与 useJournal 同一道门：模式没确认前别读；模式变了重读（否则云端模式下读的是本机那份）
  const modeState = useSyncExternalStore(subscribeJournalMode, getJournalModeState, getJournalModeState);

  const reload = useCallback(async () => {
    const [list, all] = await Promise.all([listRoutines(), listExercises()]);
    setRoutines(list);
    setExercises(new Map(all.map((exercise) => [exercise.id, exercise])));
  }, []);

  useEffect(() => {
    if (!modeState.ready) return;
    void reload();
  }, [modeState.ready, modeState.mode, reload]);

  const totalSets = useMemo(
    () =>
      new Map(
        (routines ?? []).map((routine) => [
          routine.id,
          routine.items.reduce((sum, item) => sum + item.targetSets, 0),
        ]),
      ),
    [routines],
  );

  async function handleDelete(routine: Routine) {
    setError(null);
    setUndoError(null);
    if (confirmId !== routine.id) {
      setConfirmId(routine.id);
      return;
    }
    setBusyId(routine.id);
    const ok = await deleteRoutine(routine.id);
    setBusyId(null);
    setConfirmId(null);
    if (!ok) {
      setError("删除没成功：浏览器没让写本地存储（无痕模式、或站点数据被禁用）。");
      return;
    }
    setSnapshot(routine);
    undo.start(routine.name);
    void reload();
  }

  async function handleUndo() {
    if (!snapshot) return;
    setUndoError(null);
    const outcome = await restoreRoutine(snapshot);
    if (outcome === "restored") {
      setSnapshot(null);
      undo.clear();
      void reload();
      return;
    }
    setUndoError(
      outcome === "conflict"
        ? "同一份计划已经被别的标签页改过，这次不再覆盖它。"
        : "没恢复成功：浏览器没让写本地存储。",
    );
  }

  if (routines == null) {
    return <p className="py-8 text-center text-[12px] text-muted">读取本地计划…</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle index="01" label="我的计划" en="Routines" aside={`${routines.length} 份`} />
        <Link
          href={ROUTES.routineNew}
          className="border border-accent bg-accent px-3 py-1.5 text-[12px] font-bold text-[rgb(var(--accent-ink))]"
        >
          + 新建计划
        </Link>
      </div>

      {snapshot && undo.pending && (
        <UndoBanner
          label={snapshot.name}
          secondsLeft={undo.secondsLeft}
          onUndo={handleUndo}
          onDismiss={() => {
            setSnapshot(null);
            undo.clear();
          }}
        />
      )}
      {(error || undoError) && (
        <p role="alert" className="border border-line border-l-2 border-l-accent px-3 py-2 text-[11px] text-accent">
          {error ?? undoError}
        </p>
      )}

      {routines.length === 0 ? (
        <EmptyState
          title="还没有任何计划"
          hint="把常练的那几天写进来，开练时点一下就把组次摊开。"
          action={{ href: ROUTES.routineNew, label: "新建一份计划" }}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {routines.map((routine) => (
            <li
              key={routine.id}
              data-routine-id={routine.id}
              className="border border-line bg-surface px-4 py-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[14px] font-bold text-ink">{routine.name}</p>
                  <p className="mt-1 font-mono text-[10px] tracking-[0.14em] text-muted">
                    {routine.items.length} 个动作 · {totalSets.get(routine.id) ?? 0} 组 · 改于{" "}
                    {formatDate(routine.updatedAt.slice(0, 10))}
                  </p>
                  {routine.note && (
                    <p className="mt-1 text-[11px] text-muted">{routine.note}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={ROUTES.workoutFromRoutine(routine.id)}
                    className="border border-accent/50 px-3 py-1.5 text-[12px] font-bold text-accent transition-colors hover:bg-accent hover:text-[rgb(var(--accent-ink))]"
                  >
                    从这份开始练
                  </Link>
                  <Link
                    href={ROUTES.routineEdit(routine.id)}
                    className="border border-line px-2.5 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
                  >
                    改
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleDelete(routine)}
                    disabled={busyId === routine.id}
                    className="border border-line px-2.5 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-60"
                  >
                    {busyId === routine.id
                      ? "删除中…"
                      : confirmId === routine.id
                        ? "确认删除"
                        : "删"}
                  </button>
                </div>
              </div>

              <ol className="mt-3 flex flex-col gap-1.5">
                {routine.items.map((item, index) => (
                  <li key={`${routine.id}-${item.exerciseId}`} className="text-[12px] text-muted">
                    <span className="mr-2 font-mono text-[10px] text-muted">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {exercises.get(item.exerciseId)?.nameZh ?? item.exerciseId}
                    <span className="ml-2 text-muted">
                      {item.targetSets} 组 × {item.targetReps} 次
                    </span>
                    {item.note && <span className="ml-2 text-muted">· {item.note}</span>}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] leading-relaxed text-muted">
        计划只存目标组次，不存重量——重量取决于当天状态和器械，开练时再填。
        从计划开练保存后，计划本身不会被改。
      </p>
    </div>
  );
}
