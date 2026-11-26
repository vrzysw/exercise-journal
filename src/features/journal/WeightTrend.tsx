"use client";

import { useEffect, useState } from "react";
import {
  TREND_HEIGHT,
  TREND_SIZE_COMPACT,
  TREND_WIDTH,
  TREND_WINDOWS,
  buildTrend,
  type TrendGeometry,
  type TrendInput,
  type TrendWindow,
} from "./weight-trend.data";
import { todayIso } from "./Parts";

/** 面板传进来的是 `BodyMetric`（`weightKg` 可能为 null），本组件自己过滤 */
interface TrendInputOrEmpty {
  date: string;
  weightKg: number | null;
}

/**
 * 体重趋势：手写 SVG 折线，不引图表库。
 *
 * 为什么不引库：这版只有一条线、三种时间窗，图表库带来的是 40 kB 的抽象和一个新的升级负担；
 * 而这里要表达的东西（点的位置、纵轴刻度、空数据怎么办）几十行就能写清。
 *
 * 为什么日期在客户端才取：`todayIso()` 依赖本地时区，服务端渲染会与客户端不一致（跨零点差一天），
 * 挂载后再算 —— 代价是首帧是骨架，与日志数据本身也是挂载后才读的节奏一致。
 *
 * 为什么窄屏换小画布：SVG 按 viewBox 等比缩放，720 宽的图塞进 390 宽的屏会把
 * 10px 的刻度字缩成 4px——看得见轮廓、读不出数字，等于没有刻度。窄屏改用 340×190 的坐标系。
 */
export function WeightTrend({ metrics }: { metrics: readonly TrendInputOrEmpty[] }) {
  const [range, setRange] = useState<TrendWindow>(30);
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

  // 没填体重的记录（理论上被数据层拦住了，但旧数据可能是 null）不进折线：
  // 把它当 0 画会得到一个掉到底部的假谷。
  const points = metrics.filter((m): m is TrendInput => m.weightKg != null);
  const geo: TrendGeometry | null = today
    ? buildTrend(points, range, today, compact ? TREND_SIZE_COMPACT : undefined)
    : null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="weight-trend-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="weight-trend-title" className="text-[13px] font-bold text-ink">
            体重趋势
            <span className="ml-2 font-mono text-[10px] font-normal tracking-[0.16em] text-muted/60">
              WEIGHT TREND
            </span>
          </h3>
          <p className="mt-1 text-[11px] leading-relaxed text-muted/70">
            一天看不出来，三周能看出来。纵轴两端留了余量，所以斜率别当绝对值读。
          </p>
          {geo?.count === 2 && (
            <p className="mt-1 text-[11px] leading-relaxed text-accent/80">
              点太少，这条线只是两点连线，别当趋势读。
            </p>
          )}
        </div>

        <div role="group" aria-label="时间窗" className="flex items-center gap-1.5">
          {TREND_WINDOWS.map((w) => (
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
        data-trend-window={range}
        data-trend-count={geo?.count ?? 0}
        data-trend-delta={geo?.deltaKg ?? ""}
      >
        {geo == null ? (
          <div className="flex h-[180px] items-center justify-center text-[11px] text-muted/50">
            正在读取本地日志…
          </div>
        ) : geo.empty ? (
          <div className="flex h-[180px] flex-col items-center justify-center gap-1 text-center">
            <p className="text-[12px] text-muted/70">这段时间没有测量记录。</p>
            <p className="text-[11px] text-muted/50">先在上面记一次，图就有第一个点。</p>
          </div>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${compact ? TREND_SIZE_COMPACT.width : TREND_WIDTH} ${
                compact ? TREND_SIZE_COMPACT.height : TREND_HEIGHT
              }`}
              className="block h-auto w-full"
              role="img"
              aria-label={`近 ${range} 天体重趋势，共 ${geo.count} 条${
                geo.deltaKg == null ? "" : `，首尾相差 ${geo.deltaKg > 0 ? "+" : ""}${geo.deltaKg} 公斤`
              }`}
            >
              <title>{`近 ${range} 天体重趋势：${geo.count} 条记录`}</title>

              {/* 纵轴刻度线 + 标签（y 由 data 层算好，组件不再重复一遍数学） */}
              {geo.yTicks.map((tick) => (
                <g key={`y-${tick.value}`}>
                  <line
                    x1={geo.plot.left}
                    y1={tick.y}
                    x2={geo.plot.right}
                    y2={tick.y}
                    stroke="rgb(var(--line))"
                    strokeWidth={1}
                  />
                  <text
                    x={geo.plot.left - 8}
                    y={tick.y + 3}
                    textAnchor="end"
                    fontSize={10}
                    fill="rgb(var(--muted))"
                    opacity={0.7}
                  >
                    {tick.value}
                  </text>
                </g>
              ))}

              {/* 横轴日期 */}
              {geo.xTicks.map((tick) => (
                <text
                  key={`x-${tick.x}-${tick.label}`}
                  x={tick.x}
                  y={geo.plot.bottom + 18}
                  textAnchor={tick.anchor}
                  fontSize={10}
                  fill="rgb(var(--muted))"
                  opacity={0.7}
                >
                  {tick.label}
                </text>
              ))}

              {geo.areaPath && <path d={geo.areaPath} fill="rgb(var(--accent) / 0.10)" stroke="none" />}

              {geo.path && (
                <path
                  d={geo.path}
                  fill="none"
                  stroke="rgb(var(--accent))"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {geo.points.map((p, i) => (
                <circle
                  key={`${p.date}-${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={geo.single ? 4 : 2.6}
                  fill="rgb(var(--accent))"
                />
              ))}
            </svg>

            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted/70">
              <span>
                近 {range} 天 {geo.count} 条
              </span>
              {geo.deltaKg != null && (
                <span className={geo.deltaKg > 0 ? "text-accent" : "text-ink"}>
                  首尾 {geo.deltaKg > 0 ? "+" : ""}
                  {geo.deltaKg} kg
                </span>
              )}
              {geo.single && <span className="text-muted/60">只有 1 条记录，再记一次就能连成线。</span>}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
