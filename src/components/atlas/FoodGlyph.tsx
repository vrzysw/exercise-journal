import type { ReactElement } from "react";
import type { FoodCategory } from "@/domain";

/**
 * 食物分类图标（7 类）。
 *
 * 同样只做"这是哪一类"的示意，不做食材插画——一张卡片上的番茄画得越像，
 * 越容易被当成"这一条就是番茄"的承诺，而它其实只是分类标记。
 */
const CATEGORY_LABELS: Record<FoodCategory, string> = {
  protein: "蛋白质类",
  carb: "主食/碳水",
  fat: "油脂类",
  vegetable: "蔬菜",
  fruit: "水果",
  dairy: "乳制品",
  supplement: "补剂",
};

export type FoodGlyphProps = {
  category: FoodCategory;
  size?: number;
  decorative?: boolean;
  className?: string;
};

export function FoodGlyph({ category, size, decorative, className }: FoodGlyphProps) {
  const label = `食物分类：${CATEGORY_LABELS[category]}`;
  const width = size ?? 40;
  const height = Math.round((width / 40) * 40);

  return (
    <svg
      viewBox="0 0 40 40"
      width={width}
      height={height}
      className={className}
      data-atlas="food-glyph"
      data-category={category}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...(decorative
        ? { "aria-hidden": true as const, focusable: "false" as const }
        : { role: "img" as const, "aria-label": label })}
    >
      {!decorative && <title>{label}</title>}
      {SHAPES[category]}
    </svg>
  );
}

const SHAPES: Record<FoodCategory, ReactElement> = {
  protein: (
    <g>
      <path d="M14 12c6-4 12 0 12 6s-6 12-12 10-6-12 0-16z" />
      <circle cx="26" cy="14" r="2.4" />
    </g>
  ),
  carb: (
    <g>
      <path d="M8 24h24" />
      <path d="M11 24c0-8 6-14 14-14" />
      <path d="M17 24c0-5 4-9 9-9" />
    </g>
  ),
  fat: (
    <g>
      <path d="M20 8c5 7 9 10 9 15a9 9 0 1 1-18 0c0-5 4-8 9-15z" />
    </g>
  ),
  vegetable: (
    <g>
      <path d="M20 30c-7 0-11-5-11-11 0-3 2-5 4-5 4 0 7 5 7 16z" />
      <path d="M20 30c7 0 11-5 11-11 0-3-2-5-4-5-4 0-7 5-7 16z" />
      <path d="M20 30V16" />
    </g>
  ),
  fruit: (
    <g>
      <circle cx="20" cy="23" r="9" />
      <path d="M20 14c0-3 2-5 5-5" />
      <path d="M20 12c-3-2-6-1-7 2 3 1 6 0 7-2z" />
    </g>
  ),
  dairy: (
    <g>
      <path d="M14 14l6-5 6 5v16l-6 4-6-4z" />
      <path d="M14 14l6 4 6-4" />
      <line x1="20" y1="18" x2="20" y2="30" />
    </g>
  ),
  supplement: (
    <g>
      <rect x="10" y="16" width="20" height="9" rx="4.5" transform="rotate(-35 20 20)" />
      <line x1="15" y1="22" x2="25" y2="16" />
    </g>
  ),
};
