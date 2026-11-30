"use client";

import { useEffect, useState } from "react";
import { TREND_SIZE_COMPACT, buildTrendSeries, type TrendGeometry } from "./weight-trend.data";
import { TrendSvg } from "./TrendSvg";
import { todayIso } from "./Parts";

/** 面板传进来的是 `BodyMetric`（`bodyFatPct` 可能为 null），本组件自己过滤 */
interface BodyFatInput {
  date: string;
  bodyFatPct: number | null;
}

/** 体脂只看两个窗口：7 天太短（体脂一天之内波动比体重还大，画出来全是噪声） */
const WINDOWS = [30, 90] as const;

/**
 * 体脂趋势（docs/17 #19）。
 *
 * 单独一张图、单独一根纵轴，不和体重画进同一张：
 * 两张图的量纲差 10 倍（80 kg vs 20%），共用一根轴的结果一定是其中一条被压成直线。
 * 「同轴」的正确理解是「各自有轴」，而不是「强行叠在一起」。
 *
 * 没有体脂数据时**整块不渲染**——大多数人在家没法测体脂，
 * 摆一个永远空着的图只会让人以为是不是坏了。
 */
export function BodyFatTrend({ metrics }: { metrics: readonly BodyFatInput[] }) {
  const [range, setRange] = useState<(typeof WINDOWS)[number]>(30);
  const [today, setToday] = useState<string | null>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    setToday(todayIso());

    const mq = window.matchMedia("(max-width: 640px)");
    setCompact(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setCompact(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const points = metrics.filter(
    (m): m is { date: string; bodyFatPct: number } => m.bodyFatPct != null,
  );
  if (points.length === 0) return null;

  const geo: TrendGeometry | null = today
    ? buildTrendSeries(
        points.map((p) => ({ date: p.date, value: p.bodyFatPct })),
        range,
        today,
        compact ? TREND_SIZE_COMPACT : undefined,
      )
    : null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="bodyfat-trend-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="bodyfat-trend-title" className="text-[13px] font-bold text-ink">
            体脂趋势
            <span className="ml-2 font-mono text-[10px] font-normal tracking-[0.16em] text-muted">
              BODY FAT TREND
            </span>
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            自己量的数，跟体脂秤的口径一起看才有意义——不同设备之间差 2–3 个点是常事。
          </p>
        </div>

        <div role="group" aria-label="时间窗" className="flex items-center gap-1.5">
          {WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setRange(w)}
              aria-pressed={range === w}
              className={
                range === w
                  ? "border border-accent bg-accent px-2.5 py-1 text-[11px] font-bold text-[rgb(var(--accent-ink))]"
                  : "border border-line px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
              }
            >
              近 {w} 天
            </button>
          ))}
        </div>
      </div>

      <div
        className="border border-line bg-surface px-3 py-3"
        data-bodyfat-trend
        data-bodyfat-window={range}
        data-bodyfat-count={geo?.count ?? 0}
        data-bodyfat-delta={geo?.deltaKg ?? ""}
      >
        {geo == null ? (
          <div className="flex h-[160px] items-center justify-center text-[11px] text-muted">
            正在读取本地日志…
          </div>
        ) : geo.empty ? (
          <div className="flex h-[160px] flex-col items-center justify-center gap-1 text-center">
            <p className="text-[12px] text-muted">这段时间没有体脂记录。</p>
            <p className="text-[11px] text-muted">填一次体脂，图就有第一个点。</p>
          </div>
        ) : (
          <>
            <TrendSvg
              geo={geo}
              compact={compact}
              unit="个百分点"
              label={`近 ${range} 天体脂趋势`}
            />
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
              <span>
                近 {range} 天 {geo.count} 条
              </span>
              {geo.deltaKg != null && (
                <span className={geo.deltaKg > 0 ? "text-accent" : "text-ink"}>
                  首尾 {geo.deltaKg > 0 ? "+" : ""}
                  {geo.deltaKg} 个百分点
                </span>
              )}
              {geo.single && <span className="text-muted">只有 1 条记录，再记一次就能连成线。</span>}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
