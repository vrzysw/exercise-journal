"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { readAfterMode } from "./read-after-mode";
import { useWorkoutHistory } from "./useJournal";
import { ROUTES } from "@/lib/routes";
import {
  deleteWorkout,
  getExerciseIndex,
  getWorkoutById,
  restoreWorkout,
  summarizeWorkout,
  type WorkoutTotals,
} from "@/data/repositories";
import { MOVEMENT_PATTERN_LABELS, type Exercise, type WorkoutLog } from "@/domain";
import { EmptyState, formatDate, formatVolume, SectionTitle } from "./Parts";
import { QueuedNotice } from "./QueuedNotice";
import { buildWorkoutIcs } from "./ics";
import { UndoBanner } from "./UndoBanner";
import { useUndoWindow } from "./use-undo";

/**
 * 训练详情：一条记录的全部事实。
 *
 * 组内排序保持录入顺序（不做任何重排）：训练者回看时记的是"第几组"，
 * 按重量排序会把第三组的力竭点顺序打乱，反而看不出当时的安排。
 */
export function WorkoutDetailPanel({ id }: { id: string }) {
  const router = useRouter();
  const [log, setLog] = useState<WorkoutLog | null>(null);
  const [totals, setTotals] = useState<WorkoutTotals | null>(null);
  const [index, setIndex] = useState<ReadonlyMap<string, Exercise> | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<WorkoutLog | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const undo = useUndoWindow();
  const { items: versions } = useWorkoutHistory(id);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [found, exerciseIndex] = await Promise.all([
        readAfterMode(() => getWorkoutById(id)),
        getExerciseIndex(),
      ]);
      if (!alive) return;
      setLog(found);
      setIndex(exerciseIndex);
      setTotals(found ? await summarizeWorkout(found) : null);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  /**
   * 生成 .ics 交给系统日历。
   * 只导出「这一次训练」这一条事件：日历是给人看的提醒，不是备份——
   * 备份走 /journal/data 的 journal.json，两者不要混。
   */
  function handleAddToCalendar() {
    if (!log) return;
    const lines = log.sets.map((s, i) => {
      const exercise = index?.get(s.exerciseId) ?? null;
      const name = exercise?.nameZh ?? s.exerciseId;
      const weight = s.weightKg > 0 ? `${s.weightKg} kg` : "自重";
      return `${i + 1}. ${name} ${weight} × ${s.reps}`;
    });
    const ics = buildWorkoutIcs({
      id: log.id,
      date: log.date,
      sessionName: log.sessionName,
      durationMin: log.durationMin,
      lines,
    });
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `训练-${log.date}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleDelete() {
    if (!log) return;
    setBusy(true);
    setUndoError(null);
    const removed = await deleteWorkout(id);
    setBusy(false);
    if (!removed) {
      // 写不进去（配额满 / 不让存）时不要把界面切成"已删除"，那是在骗人
      setUndoError("删除没成功：浏览器没让写本地存储。先清一点空间再试。");
      setConfirming(false);
      return;
    }
    setSnapshot(log);
    setConfirming(false);
    undo.start(log.sessionName);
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
    setLog(snapshot);
    setTotals(await summarizeWorkout(snapshot));
    setSnapshot(null);
    undo.clear();
  }

  // 后悔窗口一过头（或被手动关掉），就别再停留在"已删除"这一屏
  useEffect(() => {
    if (snapshot && !undo.pending) router.push(ROUTES.journalWorkout);
  }, [snapshot, undo.pending, router]);

  if (loading) return <p className="py-10 text-center text-[12px] text-muted">读取记录…</p>;

  if (!log) {
    return (
      <EmptyState
        title="这条记录不存在"
        hint="可能已经被删除，或者链接里的 id 不对。localStorage 是按浏览器存的——换浏览器就看不到。"
      />
    );
  }

  // 删掉之后先停在这一屏：撤销的 10 秒就在这里数，走了就等于放弃后悔
  if (snapshot) {
    return (
      <div className="flex flex-col gap-5 py-4">
        <UndoBanner
          label={snapshot.sessionName}
          secondsLeft={undo.secondsLeft}
          busy={busy}
          onUndo={() => void handleUndo()}
          onDismiss={() => undo.clear()}
        />
        <p className="text-[12px] leading-relaxed text-muted">
          这条记录已经从本地删掉了。窗口一过就真没了，界面会自动回到列表。
        </p>
        {undoError && (
          <p role="alert" className="border border-accent/50 border-l-2 bg-accent/[0.08] px-4 py-2.5 text-[12px] text-accent">
            {undoError}
          </p>
        )}
        <Link href={ROUTES.journalWorkout} className="text-[11px] text-muted hover:text-accent">
          ← 返回列表
        </Link>
      </div>
    );
  }

  /** 把连续的同一动作折叠成一块，附组内序号 */
  const blocks: { exerciseId: string; sets: { reps: number; weightKg: number; rpe?: number }[] }[] = [];
  for (const s of log.sets) {
    const set = {
      reps: s.reps,
      weightKg: s.weightKg,
      ...(typeof s.rpe === "number" ? { rpe: s.rpe } : {}),
    };
    const last = blocks[blocks.length - 1];
    if (last && last.exerciseId === s.exerciseId) {
      last.sets.push(set);
    } else {
      blocks.push({ exerciseId: s.exerciseId, sets: [set] });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-3">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="font-mono text-[11px] text-muted">{formatDate(log.date)}</span>
          <h1 className="text-[26px] font-extrabold leading-none tracking-tight text-ink">
            {log.sessionName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px]">
          <button
            type="button"
            onClick={handleAddToCalendar}
            data-ics-download
            className="border border-line px-2.5 py-1 text-muted transition-colors hover:border-accent/60 hover:text-accent"
          >
            加入日历
          </button>
          <Link
            href={ROUTES.workoutCopy(log.id)}
            className="border border-line px-2.5 py-1 text-muted transition-colors hover:border-accent/60 hover:text-accent"
            data-copy-workout
          >
            按这次再练一次
          </Link>
          <Link
            href={ROUTES.workoutEdit(log.id)}
            className="border border-line px-2.5 py-1 text-muted transition-colors hover:border-accent/60 hover:text-accent"
          >
            编辑这条记录
          </Link>
          <Link href={ROUTES.journalWorkout} className="text-muted hover:text-accent">
            ← 返回列表
          </Link>
        </div>
      </div>

      {/* 断网时记的这条只在本机：说清楚「待上传」还是「上传失败」，别让它看起来已经上云 */}
      <QueuedNotice targetId={log.id} />

      {totals && (
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border border-line bg-surface/40 px-4 py-3">
          {[
            { label: "动作", value: totals.exerciseCount },
            { label: "组", value: totals.setCount },
            { label: "总容量", value: formatVolume(totals.volumeKg) },
            { label: "最重一组", value: totals.topWeightKg > 0 ? `${totals.topWeightKg} kg` : "自重" },
            { label: "时长", value: `${log.durationMin} 分` },
          ].map((item) => (
            <div key={item.label} className="flex items-baseline gap-2">
              <span className="font-mono text-[15px] font-bold text-accent">{item.value}</span>
              <span className="text-[11px] text-muted">{item.label}</span>
            </div>
          ))}
        </div>
      )}

      <section className="flex flex-col gap-3">
        <SectionTitle index="01" label="组次明细" en="Sets" aside={`${log.sets.length} 组`} />
        <div className="flex flex-col gap-5">
          {blocks.map((block, blockIndex) => {
            const exercise = index?.get(block.exerciseId) ?? null;
            return (
              <div key={`${block.exerciseId}-${blockIndex}`} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[14px] font-bold text-ink">
                    {exercise?.nameZh ?? "未知动作"}
                    {exercise && (
                      <span className="ml-2 text-[11px] font-normal text-muted">
                        {exercise.nameEn} · {MOVEMENT_PATTERN_LABELS[exercise.pattern]}
                        {exercise.isCompound ? " · 复合" : " · 孤立"}
                      </span>
                    )}
                  </h3>
                  {exercise && (
                    <Link
                      href={ROUTES.exercise(exercise.slug)}
                      className="text-[10px] text-muted hover:text-accent"
                    >
                      看动作要点 →
                    </Link>
                  )}
                </div>
                <table className="w-full max-w-2xl border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line">
                      {["组", "次数", "重量", "RPE", "容量"].map((h) => (
                        <th
                          key={h}
                          scope="col"
                          className="py-1.5 pr-3 text-[10px] font-normal tracking-[0.18em] text-muted"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.sets.map((s, i) => (
                      <tr key={i} className="border-b border-line/50">
                        <td className="py-1.5 pr-3 font-mono text-[12px] text-muted">{i + 1}</td>
                        <td className="py-1.5 pr-3 font-mono text-[12px] text-ink">{s.reps}</td>
                        <td className="py-1.5 pr-3 font-mono text-[12px] text-ink">
                          {s.weightKg > 0 ? `${s.weightKg} kg` : "自重"}
                        </td>
                        <td className="py-1.5 pr-3 font-mono text-[12px] text-muted">
                          {s.rpe ?? "—"}
                        </td>
                        <td className="py-1.5 pr-3 font-mono text-[12px] text-muted">
                          {s.weightKg > 0 ? `${Math.round(s.reps * s.weightKg)} kg` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </section>

      {versions.length > 0 && (
        <section className="flex flex-col gap-2" data-workout-history>
          <SectionTitle index="03" label="历史版本" en="Versions" aside={`${versions.length} 版`} />
          <ul className="flex flex-col divide-y divide-line border border-line">
            {versions.map((version) => {
              const sets = version.snapshot.sets.length;
              const volume = version.snapshot.sets.reduce((sum, set) => sum + set.reps * set.weightKg, 0);
              return (
                <li key={version.revision} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5">
                  <span className="text-[13px] text-ink">
                    第 {version.revision} 版 · {formatDate(version.snapshot.date)}
                  </span>
                  <span className="font-mono text-[11px] text-muted">
                    {sets} 组 · {formatVolume(volume)} · 改于{" "}
                    {new Date(version.createdAt).toLocaleDateString("zh-CN")}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-muted">只读快照：每次编辑保存前自动存档，不能回滚到旧版。</p>
        </section>
      )}

      {log.note && (
        <section className="flex flex-col gap-2">
          <SectionTitle index="02" label="当时的备注" en="Note" />
          <p className="border-l-2 border-accent/40 bg-surface/30 px-4 py-3 text-[13px] leading-relaxed text-ink">
            {log.note}
          </p>
        </section>
      )}

      {undoError && (
        <p role="alert" className="border border-accent/50 border-l-2 bg-accent/[0.08] px-4 py-2.5 text-[12px] text-accent">
          {undoError}
        </p>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-[10px] text-muted">
          记录于 {new Date(log.createdAt).toLocaleString("zh-CN", { hour12: false })}
          {log.updatedAt !== log.createdAt &&
            ` · 最后修改 ${new Date(log.updatedAt).toLocaleString("zh-CN", { hour12: false })}`}
        </p>
        {confirming ? (
          <span className="flex items-center gap-2">
            <span className="text-[11px] text-muted">删除后 10 秒内可撤销，确认？</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDelete()}
              className="border border-accent/60 px-3 py-1.5 text-[11px] text-accent hover:bg-accent hover:text-[rgb(var(--accent-ink))] disabled:opacity-50"
            >
              {busy ? "删除中…" : "确认删除"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="text-[11px] text-muted hover:text-ink"
            >
              取消
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
          >
            删除这条记录
          </button>
        )}
      </section>
    </div>
  );
}
