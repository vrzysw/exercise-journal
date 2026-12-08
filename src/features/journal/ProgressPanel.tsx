"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ROUTES } from "@/lib/routes";
import { isDemoId, relativeStrengthFromSummary } from "@/domain";
import type { RelativeStrengthRow } from "@/domain";
import {
  EmptyState,
  SectionTitle,
  StatStrip,
  formatDateShort,
  formatVolume,
  todayIso,
} from "./Parts";
import { useBodyMetrics, useExerciseSummary, usePagedWorkouts, useWorkoutDates } from "./useJournal";

/**
 * 进度页：把所有训练记录按「动作」重新聚一次。
 *
 * 为什么值得单独一页：训练日志是按**日期**存的，天然回答「那天练了什么」；
 * 但练三个月之后真正想知道的是「卧推涨了没有」。这两个问题的切法是正交的，
 * 挤在一个列表里只会互相妨碍，所以列表页按日期、这里按动作。
 *
 * 口径与动作详情页的「你的记录」完全一致（都走 `@/domain` 的 progress 模块），
 * 唯一差别是这里一次列出所有动作，那边只看一个。
 */

export interface ProgressExercise {
  id: string;
  slug: string;
  nameZh: string;
}

export function ProgressPanel({ exercises }: { exercises: readonly ProgressExercise[] }) {
  /*
   * M6-6b：这里不再拉「整本训练（含全部组次）」。
   * - 日期：`listWorkoutDates()` 只取 id+date，用来数次训练与 12 周频率；
   * - 按动作的汇总：`exercise_summary` RPC（本机走同一份域函数）；
   * - 相对力量：由汇总行里的 topSetKg/lastDate + 体重序列算，不用训练明细。
   */
  const { items: dates, loading: datesLoading } = useWorkoutDates();
  const { items: rows, loading: summaryLoading } = useExerciseSummary();
  const { items: metrics } = useBodyMetrics();
  const loading = datesLoading || summaryLoading;

  const { real, demoWorkouts } = useMemo(
    () => ({
      real: dates.filter((item) => !item.demo),
      demoWorkouts: dates.filter((item) => item.demo).length,
    }),
    [dates],
  );

  const today = todayIso();
  // 未来日期的记录不算「已经练过」（docs/17 #34）：计划里排到下周的一课被误记成已完成时，
  // 不该立刻出现在纪录里。真实有几条未来记录单独数出来，用来在页脚加一句实话。
  const futureCount = useMemo(() => real.filter((w) => w.date > today).length, [real, today]);
  const past = useMemo(() => real.filter((w) => w.date <= today), [real, today]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => ({
        setCount: acc.setCount + row.setCount,
        volumeKg: acc.volumeKg + row.volumeKg,
      }),
      { setCount: 0, volumeKg: 0 },
    );
  }, [rows]);

  const nameOf = useMemo(() => {
    const map = new Map(exercises.map((e) => [e.id, e]));
    return (id: string) => map.get(id) ?? null;
  }, [exercises]);

  const weeks = useMemo(() => countRecentWeeks(past, 12), [past]);

  /*
   * 相对力量（docs/17 #32）：体重序列只取「有体重、不是示例」的那些。
   * 示例数据里的体重不进分母——否则所有人一打开页面都看到一个编出来的倍数。
   */
  const weights = useMemo(() => {
    const samples: { date: string; weightKg: number }[] = [];
    for (const m of metrics) {
      if (isDemoId(m.id)) continue;
      if (m.date > today) continue;
      const kg = m.weightKg;
      // 体脂率可以空、腰围可以空，但这里的体重必须有值；null 不是 0 kg，直接跳过
      if (kg == null || !Number.isFinite(kg) || kg <= 0) continue;
      samples.push({ date: m.date, weightKg: kg });
    }
    return samples;
  }, [metrics, today]);  const relativeRows = useMemo(
    () => relativeStrengthFromSummary(rows, weights),
    [rows, weights],
  );

  /*
   * M9-4 本周回顾：只取最近 100 条（覆盖两周绰绰有余），避免为一张周报把整本日志的组次都拉回来。
   * 容量按「次数 × 重量」现算，与列表页同口径；自重动作为 0，不是没练。
   */
  const { items: recentWorkouts } = usePagedWorkouts(100);
  const weekly = useMemo(() => {
    const todayDate = new Date(`${today}T00:00:00`);
    const weekday = (todayDate.getDay() + 6) % 7;
    const monday = new Date(todayDate);
    monday.setDate(todayDate.getDate() - weekday);
    const prevMonday = new Date(monday);
    prevMonday.setDate(monday.getDate() - 7);

    const summarize = (list: readonly { date: string; sets: readonly { reps: number; weightKg: number }[] }[]) => {
      let volume = 0;
      let setCount = 0;
      let sessions = 0;
      for (const log of list) {
        sessions += 1;
        for (const set of log.sets) {
          if (!Number.isFinite(set.reps) || set.reps <= 0) continue;
          const kg = Number.isFinite(set.weightKg) && set.weightKg > 0 ? set.weightKg : 0;
          volume += kg * set.reps;
          setCount += 1;
        }
      }
      return { volume, setCount, sessions };
    };

    const iso = (d: Date) => d.toLocaleDateString("sv-SE");
    const start = iso(monday);
    const prevStart = iso(prevMonday);
    const thisWeek = recentWorkouts.filter((w) => w.date >= start && w.date <= today);
    const lastWeek = recentWorkouts.filter((w) => w.date >= prevStart && w.date < start);
    return { thisWeek: summarize(thisWeek), lastWeek: summarize(lastWeek), start, prevStart };
  }, [recentWorkouts, today]);

  /** 本周体重/腰围的首尾差：只取有值、不是示例、日期在本周内的样本 */
  const weeklyBody = useMemo(() => {
    const inWeek = metrics
      .filter((m) => !isDemoId(m.id) && m.date >= weekly.start && m.date <= today)
      .sort((a, b) => a.date.localeCompare(b.date));
    const weight = inWeek.filter((m) => m.weightKg != null && Number.isFinite(m.weightKg) && (m.weightKg ?? 0) > 0);
    const waist = inWeek.filter((m) => m.waistCm != null && Number.isFinite(m.waistCm) && (m.waistCm ?? 0) > 0);
    const delta = (list: typeof inWeek, key: "weightKg" | "waistCm") => {
      if (list.length < 2) return null;
      const first = Number(list[0][key]);
      const last = Number(list[list.length - 1][key]);
      return Number.isFinite(first) && Number.isFinite(last) ? last - first : null;
    };
    return {
      weight: delta(weight, "weightKg"),
      waist: delta(waist, "waistCm"),
      weightCount: weight.length,
    };
  }, [metrics, weekly.start, today]);

  /*
   * M9-5 纪录墙：按「单组最大重量」排前 8。
   * 汇总里没有「最大重量那一组的次数/日期」，所以这里不编 1RM——
   * 1RM 要逐组数据，动作详情页有；这里只报可核对的重量与最近一次。
   */
  const recordRows = useMemo(
    () => [...rows].filter((row) => row.topSetKg > 0).sort((a, b) => b.topSetKg - a.topSetKg).slice(0, 8),
    [rows],
  );

  return (
    <div className="flex flex-col gap-7">
      {/*
        加载中不显示 0：那是编出来的读数（用户真有 30 组，先被告知 0 组再跳变）。
        统一显示 —，让「还没有数据」和「还在读」在视觉上说得清。
      */}
      <StatStrip
        items={[
          { label: "个动作有记录", value: loading ? "—" : rows.length },
          { label: "组", value: loading ? "—" : totals.setCount },
          {
            label: "总容量",
            value: loading ? "—" : formatVolume(Math.round(totals.volumeKg)),
          },
          { label: "次训练", value: loading ? "—" : real.length },
        ]}
      />

      <section className="flex flex-col gap-3">
        <SectionTitle
          index="01"
          label="按动作看进度"
          en="By exercise"
          aside={loading ? "" : `${rows.length} 个动作`}
        />
        {loading ? (
          <p className="py-6 text-center text-[12px] text-muted">读取本地日志…</p>
        ) : rows.length === 0 ? (
          <EmptyState
            title="还没有可以比较的训练记录"
            hint={
              demoWorkouts > 0
                ? "库里那几条是示例数据，不计入进度。记下你自己的第一次训练后，这里会按动作列出最大重量与总容量。"
                : "记下第一次真实训练，这里就会按动作列出最大重量与总容量；同一个动作练过两次以上，才看得出涨没涨。"
            }
          />
        ) : (
          <div
            className="overflow-x-auto"
            // 手机上表格横向溢出时，键盘/读屏用户也要能滚进来（overflow 容器默认不可聚焦）
            tabIndex={0}
            role="group"
            aria-label="训练进度表，内容较宽时可横向滚动"
          >
            <table className="w-full min-w-[560px] border-collapse text-left" data-progress-table>
              <caption className="sr-only">
                按动作汇总的训练进度：最近一次日期、练了几次、单组最大重量、单组最多次数、累计容量
              </caption>
              <thead>
                <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                  <th scope="col" className="py-2 pr-3 font-normal">
                    动作
                  </th>
                  <th scope="col" className="py-2 pr-3 font-normal">
                    最近一次
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-normal">
                    练了几次
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-normal">
                    最大重量
                  </th>
                  <th scope="col" className="hidden py-2 pr-3 text-right font-normal sm:table-cell">
                    单组最多次数
                  </th>
                  <th scope="col" className="hidden py-2 text-right font-normal sm:table-cell">
                    累计容量
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const exercise = nameOf(row.exerciseId);
                  return (
                    <tr key={row.exerciseId} className="border-b border-line/60 align-baseline">
                      <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                        {exercise ? (
                          <Link
                            href={ROUTES.exercise(exercise.slug)}
                            className="text-[13px] text-ink transition-colors hover:text-accent"
                          >
                            {exercise.nameZh}
                          </Link>
                        ) : (
                          // 动作库里查不到的 id（历史数据、导入的旧记录）也要照样显示，不能整行消失
                          <span className="text-[13px] text-muted">{row.exerciseId}</span>
                        )}
                      </th>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-muted">
                        {formatDateShort(row.lastDate)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-[11px] text-ink">
                        {row.sessions}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-[11px] text-ink">
                        {row.topSetKg > 0 ? `${row.topSetKg} kg` : "自重"}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-[11px] text-ink">
                        {row.maxReps} 次
                      </td>
                      <td className="py-2.5 text-right font-mono text-[11px] text-muted">
                        {row.volumeKg > 0 ? formatVolume(Math.round(row.volumeKg)) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {/* 窄屏上表格是横向滚动的：得先说出来，否则用户以为「就这两列」 */}
        {!loading && rows.length > 0 && (
          <p className="text-[10px] text-muted sm:hidden">这张表有 6 列，左右滑动看全。</p>
        )}
      </section>

      <section className="flex flex-col gap-3" data-weekly-review>
        <SectionTitle
          index="02"
          label="本周回顾"
          en="This week"
          aside={loading ? "" : `${weekly.thisWeek.sessions} 次训练`}
        />
        {loading ? (
          <p className="py-6 text-center text-[12px] text-muted">读取本地日志…</p>
        ) : (
          <>
            <StatStrip
              items={[
                {
                  label: "训练次数",
                  value: weekly.thisWeek.sessions,
                },
                {
                  label: "容量",
                  value:
                    weekly.thisWeek.volume > 0
                      ? formatVolume(Math.round(weekly.thisWeek.volume))
                      : "0",
                },
                { label: "组", value: weekly.thisWeek.setCount },
                {
                  label: "体重变化",
                  value:
                    weeklyBody.weight == null
                      ? "—"
                      : `${weeklyBody.weight > 0 ? "+" : ""}${weeklyBody.weight.toFixed(1)} kg`,
                },
              ]}
            />
            <p className="text-[11px] leading-relaxed text-muted" data-weekly-note>
              上周同期 {weekly.lastWeek.sessions} 次
              {weekly.lastWeek.volume > 0 ? ` · ${formatVolume(Math.round(weekly.lastWeek.volume))}` : ""}。
              {weeklyBody.weightCount < 2 && " 本周体重记录不足两次，变化先不报。"}
              {weeklyBody.waist != null && ` 腰围变化 ${weeklyBody.waist > 0 ? "+" : ""}${weeklyBody.waist.toFixed(1)} cm。`}
            </p>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3" data-record-wall>
        <SectionTitle
          index="03"
          label="纪录墙"
          en="Records"
          aside={loading ? "" : `按单组最大重量 · 前 ${recordRows.length} 个`}
        />
        {loading ? (
          <p className="py-6 text-center text-[12px] text-muted">读取本地日志…</p>
        ) : recordRows.length === 0 ? (
          <EmptyState
            title="还没有可比较的重量"
            hint="记几次带重量的训练，这里会按动作列出当前最大重量与最近一次。"
            action={{ href: ROUTES.journalNew, label: "记一笔训练" }}
          />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {recordRows.map((row) => {
              const exercise = nameOf(row.exerciseId);
              return (
                <li key={row.exerciseId} className="border border-line px-3 py-3" data-record-row={row.exerciseId}>
                  <p className="text-[13px] font-bold text-ink">
                    {exercise ? (
                      <Link href={ROUTES.exercise(exercise.slug)} className="hover:text-accent">
                        {exercise.nameZh}
                      </Link>
                    ) : (
                      row.exerciseId
                    )}
                  </p>
                  <p className="mt-1 font-mono text-[18px] text-accent">{row.topSetKg} kg</p>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {row.maxReps} 次 · {formatDateShort(row.lastDate)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle index="04" label="最近 12 周训练频率" en="Frequency" aside={`${weeks.reduce((s, w) => s + w.count, 0)} 次`} />
        <WeeklyBars weeks={weeks} />
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle
          index="05"
          label="相对力量"
          en="Relative strength"
          aside={relativeRows.some((r) => r.ratio !== null) ? "单组最大 ÷ 体重" : ""}
        />
        <RelativeStrengthTable rows={relativeRows} nameOf={nameOf} loading={loading} hasAnyWeight={weights.length > 0} />
      </section>

      <p className="text-[11px] leading-relaxed text-muted">
        进度只按「次数与重量」这两个你自己填的数算，不含体感与心率。示例数据不计入。
        容量 = 重量 × 次数，所以自重动作的容量是 0——那不是没练，是没有重量可乘。
        {futureCount > 0 && (
          <>
            {" "}
            另有 {futureCount} 条记录的日期在今天之后，还没发生，所以没算进来。
          </>
        )}
      </p>
    </div>
  );
}

interface WeekBucket {
  /** 周一日期 YYYY-MM-DD */
  startIso: string;
  count: number;
}

/**
 * 最近 N 周（周一起算）的训练次数。
 *
 * 之所以不写进存储：这类统计一旦落盘，删一条记录不同步更新就会对不上，
 * 派生永远是对的、缓存字段会撒谎（和「今日状态」同一条理由）。
 */
function countRecentWeeks(
  workouts: readonly { date: string }[],
  weekCount: number,
): WeekBucket[] {
  const todayWeekdayIndex = (new Date().getDay() + 6) % 7; // 周一 = 0
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - todayWeekdayIndex);

  const buckets: WeekBucket[] = [];
  for (let i = weekCount - 1; i >= 0; i -= 1) {
    const start = new Date(monday);
    start.setDate(start.getDate() - i * 7);
    buckets.push({ startIso: start.toLocaleDateString("sv-SE"), count: 0 });
  }

  for (const workout of workouts) {
    const day = new Date(`${workout.date}T00:00:00`);
    if (Number.isNaN(day.getTime())) continue;
    const diffDays = Math.floor((monday.getTime() - day.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays < 0) continue; // 未来的日期不进统计
    const index = buckets.length - 1 - Math.floor(diffDays / 7);
    if (index < 0 || index >= buckets.length) continue;
    buckets[index].count += 1;
  }

  return buckets;
}

function RelativeStrengthTable({
  rows,
  nameOf,
  loading,
  hasAnyWeight,
}: {
  rows: readonly RelativeStrengthRow[];
  nameOf: (id: string) => ProgressExercise | null;
  loading: boolean;
  hasAnyWeight: boolean;
}) {
  if (loading) {
    return <p className="py-6 text-center text-[12px] text-muted">读取本地日志…</p>;
  }
  if (rows.length === 0) {
    return (
      <EmptyState
        title="还没有可以比较的动作"
        hint="先记几次带重量的训练。相对力量要用「单组最大重量 ÷ 体重」，两样都得有。"
      />
    );
  }

  const missingCopy = (row: RelativeStrengthRow): string => {
    switch (row.missingReason) {
      case "bodyweight-exercise":
        return "自重动作，没有重量可除";
      case "no-body-weight":
        return "这次训练之前没有体重记录";
      case "stale-body-weight":
        return `体重是 ${formatDateShort(row.bodyWeightDate)} 的，隔了 ${row.bodyWeightAgeDays} 天`;
      default:
        return "";
    }
  };

  return (
    <>
      <div
        className="overflow-x-auto"
        tabIndex={0}
        role="group"
        aria-label="相对力量表，内容较宽时可横向滚动"
      >
        <table className="w-full border-collapse text-left sm:min-w-[520px]" data-relative-table>
          <caption className="sr-only">
            按动作汇总的相对力量：单组最大重量、采用的体重与日期、相对倍数
          </caption>
          <thead>
            <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              <th scope="col" className="py-2 pr-3 font-normal">
                动作
              </th>
              <th scope="col" className="py-2 pr-3 text-right font-normal">
                单组最大
              </th>
              <th scope="col" className="hidden py-2 pr-3 text-right font-normal sm:table-cell">
                用的体重
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                倍数
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const exercise = nameOf(row.exerciseId);
              return (
                <tr
                  key={row.exerciseId}
                  className="border-b border-line/60 align-baseline"
                  data-relative-row={row.exerciseId}
                >
                  <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                    {exercise ? (
                      <Link
                        href={ROUTES.exercise(exercise.slug)}
                        className="text-[13px] text-ink transition-colors hover:text-accent"
                      >
                        {exercise.nameZh}
                      </Link>
                    ) : (
                      <span className="text-[13px] text-muted">{row.exerciseId}</span>
                    )}
                    {row.ratio === null && (
                      <span className="mt-0.5 block text-[10px] text-muted">{missingCopy(row)}</span>
                    )}
                  </th>
                  <td className="py-2.5 pr-3 text-right font-mono text-[11px] text-ink">
                    {row.topSetKg > 0 ? `${row.topSetKg} kg` : "自重"}
                  </td>
                  <td className="hidden py-2.5 pr-3 text-right font-mono text-[11px] text-muted sm:table-cell">
                    {row.bodyWeightKg > 0 ? `${row.bodyWeightKg} kg` : "—"}
                  </td>
                  <td
                    className="py-2.5 text-right font-mono text-[12px] text-accent"
                    data-relative-ratio={row.ratio === null ? "" : String(row.ratio)}
                  >
                    {row.ratio === null ? "—" : `${row.ratio.toFixed(2)}×`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {/* 窄屏只留「动作 / 单组最大 / 倍数」三列：倍数才是这一节的重点，不能滑出去才看见 */}
      <p className="text-[10px] text-muted sm:hidden">
        窄屏上只显示三列：倍数要往右看的话，横向滑动表格即可。
      </p>
      <p className="text-[11px] leading-relaxed text-muted">
        倍数 = 单组最大重量 ÷ 那次训练当天或之前最近的一条体重。
        {hasAnyWeight
          ? " 那条体重隔了 30 天以上就不算倍数——拿三个月前的体重除今天的力量，是假精确。"
          : " 现在还没有体重记录，所以只列了重量、没有倍数：去「身体指标」记一次体重就有了。"}
      </p>
    </>
  );
}

function WeeklyBars({ weeks }: { weeks: readonly WeekBucket[] }) {
  const peak = Math.max(0, ...weeks.map((w) => w.count));
  // 柱子的比例尺至少为 1，避免全 0 时除零；但文案要说真话（0 次时不许写「最多一周 1 次」）
  const scale = Math.max(1, peak);
  const total = weeks.reduce((sum, w) => sum + w.count, 0);

  return (
    <figure data-weekly-weeks={weeks.length}>
      {/* 柱子限宽：12 根摊满 1140px 会变成 12 块砖，读不出「哪周在练」 */}
      <div className="flex h-[72px] items-end justify-between gap-2 border-b border-line" aria-hidden>
        {weeks.map((week) => (
          <div key={week.startIso} className="flex h-full w-full max-w-[36px] flex-col justify-end">
            <div
              className={week.count === 0 ? "w-full bg-muted/30" : "w-full bg-accent/70"}
              style={{ height: week.count === 0 ? 3 : `${Math.round((week.count / scale) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <figcaption className="mt-1.5 flex items-baseline justify-between font-mono text-[10px] text-muted">
        <span>{formatDateShort(weeks[0]?.startIso ?? "")} 起</span>
        <span>
          共 {total} 次{peak > 0 ? ` · 最多一周 ${peak} 次` : ""}
        </span>
      </figcaption>
    </figure>
  );
}
