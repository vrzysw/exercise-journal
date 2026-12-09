"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ROUTES } from "@/lib/routes";
import { isDemoId } from "@/domain";
import { clearJournal } from "@/data/repositories";
import {
  DemoBanner,
  EmptyState,
  SectionTitle,
  StatStrip,
  formatDate,
  formatVolume,
  formatWeight,
} from "./Parts";
import { useBodyMetrics, useDietEntries, useWorkouts } from "./useJournal";

/**
 * 概览页：只回答一个问题——「最近发生了什么」。
 * 不做图表（本阶段明确排除），趋势用一行文字说清：
 * 最新体重 + 与上一次的差 + 一共记了几次。
 */
export function OverviewPanel() {
  const { items: workouts, loading: loadingWorkouts, reload: reloadWorkouts } = useWorkouts();
  const { items: bodyMetrics, loading: loadingBody, reload: reloadBody } = useBodyMetrics();
  const { items: dietEntries, reload: reloadDiet } = useDietEntries();
  const [clearing, setClearing] = useState(false);

  const totals = useMemo(() => {
    const setCount = workouts.reduce((sum, w) => sum + w.sets.length, 0);
    const volume = workouts.reduce(
      (sum, w) => sum + w.sets.reduce((s, set) => s + set.reps * set.weightKg, 0),
      0,
    );
    return { setCount, volume: Math.round(volume) };
  }, [workouts]);

  const latest = bodyMetrics[0] ?? null;
  const previous = bodyMetrics[1] ?? null;
  const latestWeight = latest?.weightKg ?? null;
  const previousWeight = previous?.weightKg ?? null;
  const delta =
    latestWeight != null && previousWeight != null ? latestWeight - previousWeight : null;

  const hasDemo =
    workouts.some((w) => isDemoId(w.id)) ||
    bodyMetrics.some((b) => isDemoId(b.id)) ||
    dietEntries.some((d) => isDemoId(d.id));

  async function handleClear() {
    setClearing(true);
    await clearJournal();
    await Promise.all([reloadWorkouts(), reloadBody(), reloadDiet()]);
    setClearing(false);
  }

  const loading = loadingWorkouts || loadingBody;

  return (
    <div className="flex flex-col gap-7">
      {hasDemo && <DemoBanner onClear={handleClear} busy={clearing} />}

      <StatStrip
        items={[
          { label: "次训练记录", value: workouts.length },
          { label: "组", value: totals.setCount },
          { label: "总容量", value: formatVolume(totals.volume) },
          { label: "条体重记录", value: bodyMetrics.length },
          { label: "条饮食记录（只读）", value: dietEntries.length },
        ]}
      />

      <section className="flex flex-col gap-3">
        <SectionTitle index="01" label="最近的训练" en="Recent sessions" aside={`${workouts.length} 条`} />
        {loading ? (
          <p className="py-6 text-center text-[12px] text-muted">读取本地日志…</p>
        ) : workouts.length === 0 ? (
          <EmptyState
            title="还没有训练记录"
            hint="点右上角「记一笔」，或者先去 /journal/workout 看列表长什么样。"
          />
        ) : (
          <ul className="divide-y divide-line border-y border-line">
            {workouts.slice(0, 4).map((log) => (
              <li key={log.id}>
                <WorkoutRow
                  id={log.id}
                  date={log.date}
                  sessionName={log.sessionName}
                  setCount={log.sets.length}
                  volume={log.sets.reduce((s, x) => s + x.reps * x.weightKg, 0)}
                  durationMin={log.durationMin ?? 0}
                />
              </li>
            ))}
          </ul>
        )}
        {workouts.length > 4 && (
          <Link href={ROUTES.journalWorkout} className="text-[11px] text-muted hover:text-accent">
            查看全部 {workouts.length} 条 →
          </Link>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle index="02" label="身体指标" en="Body metrics" aside={`最近 ${formatWeight(latestWeight)}`} />
        {bodyMetrics.length === 0 ? (
          <EmptyState
            title="还没有体重记录"
            hint="体重是唯一值得每天记一条的指标——其余指标变化太慢，记了也看不出规律。"
          />
        ) : (
          <div className="flex flex-col gap-2 border border-line bg-surface/30 px-4 py-3">
            <p className="text-[13px] text-ink">
              {formatDate(latest!.date)} 称重{" "}
              <b className="font-mono text-accent">{formatWeight(latestWeight)}</b>
              {delta != null && (
                <span className="text-muted">
                  {" "}
                  · 比上次 {delta > 0 ? "+" : ""}
                  {delta.toFixed(1)} kg
                </span>
              )}
            </p>
            <p className="text-[11px] leading-relaxed text-muted">
              单日体重受水分影响，看周均值更有意义。
              这不构成医疗建议。
            </p>
            <Link href={ROUTES.journalBody} className="text-[11px] text-muted hover:text-accent">
              全部 {bodyMetrics.length} 条记录 →
            </Link>
          </div>
        )}
      </section>

      <p className="border-t border-line pt-4 text-[11px] text-muted">
        备份、导入导出与清空在{" "}
        <Link
          href={ROUTES.journalData}
          className="text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent"
        >
          数据与备份
        </Link>
        。
      </p>
    </div>
  );
}

function WorkoutRow({
  id,
  date,
  sessionName,
  setCount,
  volume,
  durationMin,
}: {
  id: string;
  date: string;
  sessionName: string;
  setCount: number;
  volume: number;
  durationMin: number;
}) {
  return (
    <Link
      href={ROUTES.workoutLog(id)}
      className="group flex items-center justify-between gap-4 py-3 transition-colors hover:bg-surface/40"
    >
      <div className="flex min-w-0 items-baseline gap-3">
        <span className="shrink-0 font-mono text-[11px] text-muted">{formatDate(date)}</span>
        <span className="truncate text-[13px] font-bold text-ink">{sessionName}</span>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <span className="font-mono text-[11px] text-muted">
          {setCount} 组 · {formatVolume(Math.round(volume))} · {durationMin} 分
        </span>
        <span aria-hidden className="text-muted transition-colors group-hover:text-accent">
          →
        </span>
      </div>
    </Link>
  );
}
