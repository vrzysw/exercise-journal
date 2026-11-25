import type { MuscleGroupId, Region } from "@/domain";
import {
  ATLAS_PARTS,
  GROUP_LABELS,
  HEADS,
  REGION_LABELS,
  isPartActive,
} from "./muscle-map.data";

/**
 * 人体肌群示意图（正面 + 背面）。
 *
 * 刻意画成**几何示意**而不是解剖插画：
 *  - 解剖插画的"精确"是假的，画得越像越容易被当成教材；
 *  - 这里只需要回答"这块肌肉大致在身体的哪一片"，用色块就够了。
 * 所以详情页的说明句写的是「示意图：只表示位置，不表示肌肉形态」。
 *
 * 不用 <img>、不引用任何外部资源：整张图是内联 SVG，服务端渲染，零额外 JS。
 */

export type MuscleMapProps = {
  /** 高亮整个体区（列表页/筛选结果用） */
  region?: Region;
  /** 高亮单个肌群（详情页用，优先于 region） */
  group?: MuscleGroupId;
  /** 图形宽度（像素），高度按比例 240:212 */
  size?: number;
  /** 纯装饰：不参与无障碍树（卡片角标用） */
  decorative?: boolean;
  className?: string;
};

export function MuscleMap({ region, group, size, decorative, className }: MuscleMapProps) {
  const title = group
    ? `人体肌群示意图：高亮${GROUP_LABELS[group]}`
    : region
      ? `人体肌群示意图：高亮${REGION_LABELS[region]}`
      : "人体肌群示意图：正面与背面，未高亮";

  const width = size ?? 240;
  const height = Math.round((width / 240) * 212);

  return (
    <svg
      viewBox="0 0 240 212"
      width={width}
      height={height}
      className={className}
      data-atlas="muscle-map"
      data-highlight={group ?? region ?? "none"}
      {...(decorative
        ? { "aria-hidden": true as const, focusable: "false" as const }
        : { role: "img" as const, "aria-label": title })}
    >
      {!decorative && <title>{title}</title>}
      {/* 描边层：没有高亮的部件只留一条细线，保证轮廓可读 */}
      {ATLAS_PARTS.map((part) => {
        const active = isPartActive(part, group, region);
        const common = {
          "data-part": part.id,
          "data-group": part.group,
          "data-active": active ? "true" : "false",
          fill: active ? "rgb(var(--accent) / 0.22)" : "transparent",
          stroke: active ? "rgb(var(--accent))" : "rgb(var(--line-strong))",
          strokeWidth: active ? 1.6 : 1,
        } as const;
        return part.shape.kind === "rect" ? (
          <rect
            key={part.id}
            x={part.shape.x}
            y={part.shape.y}
            width={part.shape.w}
            height={part.shape.h}
            rx={part.shape.rx ?? 2}
            {...common}
          />
        ) : (
          <circle key={part.id} cx={part.shape.cx} cy={part.shape.cy} r={part.shape.r} {...common} />
        );
      })}
      {HEADS.map((h) => (
        <circle
          key={h.cx}
          cx={h.cx}
          cy={h.cy}
          r={11}
          fill="transparent"
          stroke="rgb(var(--line-strong))"
          strokeWidth={1}
          data-part="head"
        />
      ))}
      {/* 中线：让"正面 / 背面"两具身体一眼分得开 */}
      <line x1="120" y1="8" x2="120" y2="204" stroke="rgb(var(--line))" strokeWidth={1} strokeDasharray="3 5" />
    </svg>
  );
}
