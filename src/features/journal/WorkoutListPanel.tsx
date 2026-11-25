"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ROUTES } from "@/lib/routes";
import { deleteWorkout, getExerciseIndex, restoreWorkout } from "@/data/repositories";
import type { Exercise, WorkoutLog } from "@/domain";
import {
  DemoBanner,
  EmptyState,
  SectionTitle,
  formatDate,
  formatVolume,
} from "./Parts";
import { isDemoId } from "@/domain";
import { useWorkouts } from "./useJournal";
import { UndoBanner } from "./UndoBanner";
import { useUndoWindow } from "./use-undo";

/**
 * 训练列表。
 *
 * 删除用两次点击（第一次变红问确认），不做 window.confirm：
 * 原生弹窗在移动端会挡住整页，而且样式无法统一——
 * 但"误删一条训练"是真的会让人恼火，所以必须有一次显式确认。
 *
 * 确认之后还有 10 秒撤销窗口：列表上的删除是手滑重灾区，
 * 而这两步（确认 + 撤销）成本都很低，比"删了重记一遍"便宜得多。
 */
export function WorkoutListPanel() {
  const { items, loading, reload } = useWorkouts();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<WorkoutLog | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [exerciseIndex, setExerciseIndex] = useState<ReadonlyMap<string, Exercise> | null>(null);
  const undo = useUndoWindow();

  // 动作 id → 名字的索引，挂载时取一次即可（mock 不变，将来接后端再谈缓存失效）
  useEffect(() => {
    let alive = true;
    void getExerciseIndex().then((index) => {
      if (alive) setExerciseIndex(index);
    });
    return () => {
      alive = false;
    };
  }, []);

  const totals = useMemo(
    () =>
      items.map((log) => ({
        id: log.id,
        setCount: log.sets.length,
        exerciseCount: new Set(log.sets.map((s) => s.exerciseId)).size,
        volume: Math.round(log.sets.reduce((s, x) => s + x.reps * x.weightKg, 0)),
      })),
    [items],
  );

  async function handleDelete(id: string) {
    const target = items.find((w) => w.id === id) ?? null;
    setBusy(true);
    setUndoError(null);
    const ok = await deleteWorkout(id);
    await reload();
    setPendingDelete(null);
    setBusy(false);
    if (!ok) {
      setUndoError("删除没成功：浏览器没让写本地存储。先清一点空间再试。");
      return;
    }
    if (target) {
      setSnapshot(target);
      undo.start(target.sessionName);
    }
  }

  async function handleUndo() {
    if (!snapshot) return;
    setBusy(true);
    setUndoError(null);
    const result = await restoreWorkout(snapshot);
    setBusy(false);
    if (result === "failed") {
      setUndoError("撤销没成功：浏览器没让写本地存储。这条记录这次真的没了。");
      return;
    }
    if (result === "conflict") {
      setUndoError("撤销没成功：同一条记录已经被另一个标签页改过了，别覆盖它。");
      return;
    }
    setSnapshot(null);
    undo.clear();
    await reload();
  }

  const hasDemo = items.some((w) => isDemoId(w.id));

  return (
    <div className="flex flex-col gap-6">
      {hasDemo && (
        <DemoBanner
          onClear={async () => {
            const demoIds = items.filter((w) => isDemoId(w.id)).map((w) => w.id);
            setBusy(true);
            await Promise.all(demoIds.map((id) => deleteWorkout(id)));
            await reload();
            setBusy(false);
          }}
          busy={busy}
        />
      )}

      {snapshot && undo.pending && (
        <UndoBanner
          label={snapshot.sessionName}
          secondsLeft={undo.secondsLeft}
          busy={busy}
          onUndo={() => void handleUndo()}
          onDismiss={() => {
            undo.clear();
            setSnapshot(null);
          }}
        />
      )}

      {undoError && (
        <p role="alert" className="border border-accent/50 border-l-2 bg-accent/[0.08] px-4 py-2.5 text-[12px] text-accent">
          {undoError}
        </p>
      )}

      <SectionTitle
        index="01"
        label="训练记录"
        en="Workouts"
        aside={`${items.length} 条`}
      />

      {loading ? (
        <p className="py-8 text-center text-[12px] text-muted/60">读取本地日志…</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="还没有任何训练记录"
          hint="训练日志的价值不在于记下来那一刻，而在于三周后翻回去看同一动作的重量有没有动。"
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((log, i) => {
            const t = totals[i];
            const names = Array.from(new Set(log.sets.map((s) => s.exerciseId)))
              .map((id) => exerciseIndex?.get(id)?.nameZh ?? "未知动作")
              .slice(0, 4);
            return (
              <li
                key={log.id}
                className="group flex flex-col gap-2.5 border border-line bg-surface/40 px-4 py-3.5 transition-colors hover:border-line-strong"
              >
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                  <div className="flex min-w-0 items-baseline gap-3">
                    <span className="shrink-0 font-mono text-[11px] text-muted/60">
                      {formatDate(log.date)}
                    </span>
                    <Link
                      href={ROUTES.workoutLog(log.id)}
                      className="truncate text-[15px] font-bold text-ink hover:text-accent"
                    >
                      {log.sessionName}
                    </Link>
                    {isDemoId(log.id) && (
                      <span className="shrink-0 border border-line px-1.5 py-0.5 text-[9px] text-muted/70">
                        示例
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-[11px] text-muted">
                      {t.exerciseCount} 动作 · {t.setCount} 组 · {formatVolume(t.volume)} ·{" "}
                      {log.durationMin ?? 0} 分
                    </span>
                    <Link
                      href={ROUTES.workoutLog(log.id)}
                      aria-label={`查看 ${log.sessionName}`}
                      className="text-muted/50 transition-colors hover:text-accent"
                    >
                      →
                    </Link>
                  </div>
                </div>

                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[11px] text-muted/70">
                    {names.join(" / ")}
                    {log.sets.length > 0 && new Set(log.sets.map((s) => s.exerciseId)).size > 4 && " 等"}
                  </p>
                  {pendingDelete === log.id ? (
                    <span className="flex items-center gap-2">
                      <span className="text-[11px] text-muted">确认删除？</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(log.id)}
                        className="border border-accent/60 px-2 py-0.5 text-[11px] text-accent hover:bg-accent hover:text-[rgb(var(--accent-ink))] disabled:opacity-50"
                      >
                        删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(null)}
                        className="text-[11px] text-muted hover:text-ink"
                      >
                        取消
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(log.id)}
                      className="text-[11px] text-muted/50 opacity-0 transition-opacity hover:text-accent focus:opacity-100 group-hover:opacity-100"
                    >
                      删除
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[11px] leading-relaxed text-muted/60">
        点标题进详情可以「编辑这条记录」——改的是整组列表，一处改错就整张表重填一遍。
        删掉之后有 10 秒后悔窗口；窗口一过就真没了，本版没有回收站。
      </p>
    </div>
  );
}
