"use client";

import { TREND_HEIGHT, TREND_SIZE_COMPACT, TREND_WIDTH, type TrendGeometry } from "./weight-trend.data";

/**
 * 折线本体（纯展示，无状态）。
 *
 * 抽出来的理由：体重和体脂是**同一种图**（日期横轴、两端留余量的纵轴、首尾三档刻度），
 * 只有单位和文案不同。两份 SVG 复制粘贴过一次就会漂：一边改了字号、另一边忘了，
 * 页面上就出现两张"看起来一样但其实不一样"的图。
 *
 * 组件不做任何数学：坐标、刻度位置都由 `buildTrend` / `buildTrendSeries` 算好传进来，
 * 这样几何有单测，颜色和字号只靠截图看。
 */
export function TrendSvg({
  geo,
  compact,
  unit,
  label,
}: {
  geo: TrendGeometry;
  compact: boolean;
  /** 单位，只用于无障碍文案：「首尾相差 -0.5 公斤」/「-0.4 个百分点」 */
  unit: string;
  label: string;
}) {
  const deltaText =
    geo.deltaKg == null ? "" : `，首尾相差 ${geo.deltaKg > 0 ? "+" : ""}${geo.deltaKg} ${unit}`;

  return (
    <svg
      viewBox={`0 0 ${compact ? TREND_SIZE_COMPACT.width : TREND_WIDTH} ${
        compact ? TREND_SIZE_COMPACT.height : TREND_HEIGHT
      }`}
      className="block h-auto w-full"
      role="img"
      aria-label={`${label}，共 ${geo.count} 条${deltaText}`}
    >
      <title>{`${label}：${geo.count} 条记录`}</title>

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
  );
}
