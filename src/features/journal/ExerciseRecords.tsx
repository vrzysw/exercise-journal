"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ROUTES } from "@/lib/routes";
import {
  buildExerciseHistory,
  computePersonalRecords,
  describeSessionRecords,
  isDemoId,
  type ExerciseSession,
} from "@/domain";
import { EmptyState, formatDate, formatNumber, todayIso } from "./Parts";
import { useStoredWorkouts } from "./useJournal";

/**
 * 动作详情页的「你的记录」。
 *
 * 它是动作知识和个人数据之间唯一的一处交叉：
 * 左边是「这个动作怎么做」（内容库，只读、人人一样），
 * 右边是「我做到多少」（日志，只属于本人）。
 *
 * 三条界面决策：
 *   1. **示例数据不算你的纪录**。库里预置了 demo- 前缀的训练，如果把它们算进 PR，
 *      第一次打开就显示「最大重量 80 kg」，用户会以为那是自己的最好成绩。
 *      所以这里过滤掉，并在只有示例时明说一句，而不是默默显示空。
 *   2. **没有负重就不显示重量类纪录**。自重动作重量是 0，显示「0 kg」等于说
 *      「你一次都没举起来过」——比不显示更糟。只有次数可比的，就只比次数。
 *   3. **1RM 标「估算」**。公式算出来的数字不是测出来的，界面必须自己承认这一点。
 */

export interface ExerciseRecordsProps {
  exerciseId: string;
  exerciseNameZh: string;
}

/** 走势图取最近多少次训练（再多就看不清了，也超出「最近状态」的语义） */
const TREND_POINTS = 12;
/** 「最近几次」列表最多列几条 */
const RECENT_ROWS = 3;

export function ExerciseRecords({ exerciseId, exerciseNameZh }: ExerciseRecordsProps) {
  const { items: workouts, loading } = useStoredWorkouts();

  const { history, demoCount } = useMemo(() => {
    // demo- 的过滤在域层（src/domain/progress.ts）已经做过一遍，所以这里不能再拿
    // buildExerciseHistory 去数示例——那样恒为 0。示例次数只用来改措辞，单独数。
    const demoCount = workouts.filter(
      (w) => isDemoId(w.id) && w.sets.some((s) => s.exerciseId === exerciseId && s.reps > 0),
    ).length;
    return { history: buildExerciseHistory(workouts, exerciseId, { today: todayIso() }), demoCount };
  }, [workouts, exerciseId]);

  const records = useMemo(() => computePersonalRecords(history), [history]);
  // 最近这一次破了哪几项（#33）：只有两次以上、且严格超过此前最好值才为 true
  const latestFlags = useMemo(() => describeSessionRecords(history), [history]);
  const hasWeight = records.maxWeight != null;
  const recent = history.slice(-RECENT_ROWS).reverse();
  // 混合动作（有的负重、有的自重）里，自重那几次的 topSetKg 是 0——画进去会在底部砸出一个
  // 「重量掉到 0」的假谷底。有负重时只画真正举过重量的那几次。
  const trend = (hasWeight ? history.filter((s) => s.topSetKg > 0) : history).slice(-TREND_POINTS);

  return (
    <section
      aria-labelledby="your-records"
      data-exercise-records={history.length}
      className="flex flex-col gap-4 border-t border-line pt-8"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2
          id="your-records"
          className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-accent"
        >
          Your records · 你的记录
        </h2>
        <span className="min-w-0 font-mono text-[11px] leading-relaxed text-muted">
          {loading
            ? "读取中…"
            : history.length === 0
              ? "还没有记录"
              : `${history.length} 次 · ${records.setCount} 组${records.volumeKg > 0 ? ` · ${formatNumber(records.volumeKg, 1)} kg 累计` : ""}`}
        </span>
      </div>

      {loading ? (
        <p className="py-4 text-[12px] text-muted">读取本地日志…</p>
      ) : history.length === 0 ? (
        <EmptyState
          title={`还没有记过「${exerciseNameZh}」`}
          hint={
            demoCount > 0
              ? `示例训练里出现过 ${demoCount} 次，但那是示例数据，不算你的纪录。记下第一次真实训练后这里就会出现最大重量与最佳单组容量，记满两次才有走势。`
              : "记下第一次真实训练就会有最大重量、最佳单组容量这类纪录；走势要两次以上才画得出来——一次训练看不出趋势，但能留下起点。"
          }
        />
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {hasWeight ? (
              <RecordCard
                dataKey="max-weight"
                label="最大重量"
                value={formatNumber(records.maxWeight!.value, 1)}
                unit="kg"
                sub={
                  records.maxWeightReps != null
                    ? `× ${records.maxWeightReps} 次 · ${formatDate(records.maxWeight!.date)}`
                    : formatDate(records.maxWeight!.date)
                }
              />
            ) : (
              <RecordCard
                dataKey="max-reps"
                label="单组最多次数"
                value={String(records.maxReps?.value ?? 0)}
                unit="次"
                sub={records.maxReps ? formatDate(records.maxReps.date) : "—"}
              />
            )}
            {hasWeight && (
              <RecordCard
                dataKey="best-set"
                label="最佳单组容量"
                value={formatNumber(records.bestSetVolume?.value ?? 0, 1)}
                unit="kg"
                sub={records.bestSetVolume ? formatDate(records.bestSetVolume.date) : "—"}
              />
            )}
            {hasWeight && (
              <RecordCard
                dataKey="max-reps"
                label="单组最多次数"
                value={String(records.maxReps?.value ?? 0)}
                unit="次"
                sub={records.maxReps ? formatDate(records.maxReps.date) : "—"}
              />
            )}
            <RecordCard
              dataKey="one-rm"
              label="1RM 估算"
              value={records.bestOneRm ? formatNumber(records.bestOneRm.value, 1) : "—"}
              unit={records.bestOneRm ? "kg" : ""}
              sub={records.bestOneRm ? `${formatDate(records.bestOneRm.date)} · 公式估算` : hasWeight ? "这几次都超出 1–12 次区间" : "自重动作没有重量可估"}
            />
          </div>

          {trend.length >= 2 && (
            <Trend
              sessions={trend}
              hasWeight={hasWeight}
              className="mt-1"
            />
          )}

          <div className="flex flex-col gap-1.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">最近几次</p>
            <ul className="divide-y divide-line border-y border-line">
              {recent.map((session, index) => {
                // 只有「最近这一次」可能刚破纪录；旧行一律不标（避免每次刷新都像新纪录）
                const isLatest = index === 0;
                const flags = isLatest
                  ? [
                      latestFlags.maxWeight ? "最大重量" : null,
                      latestFlags.bestSetVolume ? "单组容量" : null,
                      latestFlags.maxReps ? "次数" : null,
                      latestFlags.bestOneRm ? "1RM" : null,
                    ].filter((label): label is string => label != null)
                  : [];
                return (
                  <li key={session.workoutId}>
                    <Link
                      href={ROUTES.workoutLog(session.workoutId)}
                      className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 transition-colors hover:bg-surface/40"
                    >
                      <span className="font-mono text-[11px] text-muted">
                        {formatDate(session.date)}
                      </span>
                      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] text-ink">
                        <span>
                          {session.setCount} 组 · {session.reps} 次
                          {hasWeight && ` · 最重 ${formatNumber(session.topSetKg, 1)} kg`}
                        </span>
                        {flags.length > 0 && (
                          <span
                            data-session-record={flags.length}
                            title={`这次刷新了：${flags.join("、")}`}
                            className="border border-accent/60 px-1.5 py-0.5 font-mono text-[9px] text-accent"
                          >
                            新纪录 · {flags.join(" / ")}
                          </span>
                        )}
                      </span>
                      <span aria-hidden className="text-muted">
                        →
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      <p className="text-[11px] leading-relaxed text-muted">
        {hasWeight
          ? "纪录来自你自己记的组次，示例数据不计入。1RM 是 Epley 公式的估算值，不是实测，别拿它当安全上限。"
          : "纪录来自你自己记的组次，示例数据不计入。自重动作没有重量可算，只比次数。"}
      </p>
    </section>
  );
}

function RecordCard({
  label,
  value,
  unit,
  sub,
  dataKey,
}: {
  label: string;
  value: string;
  unit: string;
  sub: string;
  dataKey: string;
}) {
  return (
    <div
      data-record={dataKey}
      className="flex flex-col gap-1 border border-line bg-surface/40 px-3 py-2.5"
    >
      <span className="text-[10px] tracking-wide text-muted">{label}</span>
      <span className="flex items-baseline gap-1">
        <b className="font-mono text-[19px] font-bold leading-none text-accent">{value}</b>
        {unit && <span className="font-mono text-[10px] text-muted">{unit}</span>}
      </span>
      <span className="text-[10px] text-muted">{sub}</span>
    </div>
  );
}

/**
 * 走势：最近 12 次训练的一根折线。
 * 有负重看「每次最重的单组」，只有一个自重动作能比时就退化成「每次最多的单组次数」。
 * 不画坐标轴刻度——12 个点画刻度只会挤成一团；上下各留 8% 余量，端点标个数字就够读。
 */
function Trend({
  sessions,
  hasWeight,
  className,
}: {
  sessions: readonly ExerciseSession[];
  hasWeight: boolean;
  className?: string;
}) {
  const width = 640;
  const height = 96;
  const pad = { top: 12, right: 8, bottom: 18, left: 8 };
  const values = sessions.map((s) => (hasWeight ? s.topSetKg : s.maxReps));
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xOf = (i: number) =>
    pad.left + (sessions.length === 1 ? plotW / 2 : (plotW * i) / (sessions.length - 1));
  const yOf = (v: number) => pad.top + plotH - (plotH * (v - min)) / span;

  const points = values.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
  const first = values[0];
  const last = values[values.length - 1];
  const delta = last - first;

  const unit = hasWeight ? " kg" : " 次";
  const label = hasWeight ? "每次最重的单组" : "每次最多的单组次数";

  return (
    <figure className={className ? `w-full ${className}` : "w-full"} data-trend-metric={hasWeight ? "weight" : "reps"}>
      {/*
        宽度 100% 高度 auto：SVG 的 viewBox 是 640×96，浏览器按比例算高度。
        之前写成固定 h-[96px]，在 1440 宽屏上会触发默认的 preserveAspectRatio="meet"——
        内容按 1:1 居中，左右各留一大片空，折线只占中间 640 px，看起来像画歪了。
      */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full"
        role="img"
        aria-label={`${label}，最近 ${sessions.length} 次训练：从 ${formatNumber(first, 1)}${unit.trim()} 到 ${formatNumber(last, 1)}${unit.trim()}，${
          delta === 0 ? "没有变化" : delta > 0 ? `增加 ${formatNumber(delta, 1)}` : `减少 ${formatNumber(Math.abs(delta), 1)}`
        }`}
      >
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={pad.top + plotH}
          y2={pad.top + plotH}
          stroke="rgb(var(--line))"
          strokeWidth={1}
        />
        <polyline
          points={points}
          fill="none"
          stroke="rgb(var(--accent))"
          strokeWidth={1.75}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {values.map((v, i) => (
          <circle
            key={`${sessions[i].workoutId}-${i}`}
            cx={xOf(i)}
            cy={yOf(v)}
            r={i === values.length - 1 ? 3 : 2}
            fill="rgb(var(--accent))"
          />
        ))}
        <text x={xOf(0)} y={height - 4} fontSize={9} fill="rgb(var(--muted))" textAnchor="start">
          {formatDate(sessions[0].date)}
        </text>
        <text
          x={xOf(values.length - 1)}
          y={height - 4}
          fontSize={9}
          fill="rgb(var(--muted))"
          textAnchor="end"
        >
          {formatDate(sessions[sessions.length - 1].date)}
        </text>
      </svg>
      {/* 窄屏两段会挤在一起：允许换行，别让「+25」被裁掉半个 */}
      <figcaption className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 font-mono text-[10px] text-muted">
        <span>
          最近一次 {hasWeight ? "最重组" : "最多组"} {formatNumber(last, 1)}
          {unit}
        </span>
        <span>
          区间起点 {formatNumber(first, 1)}
          {unit} · {delta === 0 ? "无变化" : `${delta > 0 ? "+" : ""}${formatNumber(delta, 1)}`}
        </span>
      </figcaption>
    </figure>
  );
}
