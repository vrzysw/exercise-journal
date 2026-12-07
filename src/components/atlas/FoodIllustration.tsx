import type { ReactElement } from "react";
import type { FoodCategory } from "@/domain";

/**
 * 食物类别的参考插画（7 类，自绘、零外链）。
 *
 * 和 FoodGlyph 的分工：
 * - FoodGlyph 是 30px 的"分类标记"，用在密集列表里；
 * - FoodIllustration 是 56px 的"这张卡大概是什么吃的"，要能一眼看出类别。
 *
 * 统一画法：单色（currentColor）+ 三段透明度（描边 1、主体 0.85、高光 0.25），
 * 深色底上换 `text-accent` 就能直接变色，不额外引入图片资源与许可问题。
 */
export type FoodIllustrationProps = {
  category: FoodCategory;
  size?: number;
  decorative?: boolean;
  className?: string;
};

const CATEGORY_LABELS: Record<FoodCategory, string> = {
  protein: "蛋白质类",
  carb: "主食/碳水",
  fat: "油脂类",
  vegetable: "蔬菜",
  fruit: "水果",
  dairy: "乳制品",
  supplement: "补剂",
};

export function FoodIllustration({
  category,
  size = 56,
  decorative = true,
  className,
}: FoodIllustrationProps) {
  const label = `食物类别：${CATEGORY_LABELS[category]}`;
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      data-food-illustration={category}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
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
      {/* 鸡腿 */}
      <path
        d="M25 33c-8-7-7-18 2-23 8-5 18 0 21 8 3 8-3 16-11 17-5 1-9 0-12-2z"
        fill="currentColor"
        fillOpacity={0.3}
      />
      <path d="M25 33c-8-7-7-18 2-23 8-5 18 0 21 8 3 8-3 16-11 17-5 1-9 0-12-2z" />
      <path d="M27 35l-7 9" strokeWidth={3.4} strokeOpacity={0.6} />
      <circle cx="18" cy="46" r="3" fill="currentColor" fillOpacity={0.45} />
      <path d="M33 14c4-2 8 0 9 4" strokeOpacity={0.5} />
    </g>
  ),
  carb: (
    <g>
      {/* 米饭碗 */}
      <path d="M13 31h38c-1 9-8 16-19 16s-18-7-19-16z" fill="currentColor" fillOpacity={0.32} />
      <path d="M13 31h38c-1 9-8 16-19 16s-18-7-19-16z" />
      {/* 米饭堆 */}
      <path d="M18 31c1-6 5-10 10-10 3 0 5 1 7 3 2-3 5-4 8-3 5 1 7 5 7 10" />
      <path d="M25 24c1-3 3-5 6-5" fillOpacity={0.2} />
      {/* 筷子 */}
      <path d="M37 8l9 18M42 7l8 18" strokeOpacity={0.55} />
    </g>
  ),
  fat: (
    <g>
      {/* 牛油果 */}
      <path
        d="M32 14c8 0 13 7 13 15 0 10-6 20-13 20s-13-10-13-20c0-8 5-15 13-15z"
        fill="currentColor"
        fillOpacity={0.28}
      />
      <path d="M32 14c8 0 13 7 13 15 0 10-6 20-13 20s-13-10-13-20c0-8 5-15 13-15z" />
      <circle cx="32" cy="37" r="6" fill="currentColor" fillOpacity={0.32} />
      <path d="M32 14c0-4 3-7 6-8" />
      {/* 油滴 */}
      <path d="M48 12c2 3 4 5 4 7a4 4 0 0 1-8 0c0-2 2-4 4-7z" fillOpacity={0.2} />
    </g>
  ),
  vegetable: (
    <g>
      {/* 西兰花 */}
      <path d="M24 34h16v10c0 3-3 6-8 6s-8-3-8-6z" fill="currentColor" fillOpacity={0.2} />
      <circle cx="24" cy="24" r="7" fill="currentColor" fillOpacity={0.3} />
      <circle cx="33" cy="20" r="8" fill="currentColor" fillOpacity={0.3} />
      <circle cx="41" cy="26" r="7" fill="currentColor" fillOpacity={0.3} />
      <circle cx="33" cy="29" r="7" fill="currentColor" fillOpacity={0.3} />
      <path d="M24 31v13M32 31v17M40 31v13" />
      <path d="M16 44c4-3 9-4 16-4s12 1 16 4" strokeOpacity={0.5} />
    </g>
  ),
  fruit: (
    <g>
      {/* 苹果 */}
      <path
        d="M32 20c4-3 10-2 13 2 5 7 1 21-6 27-3 2-5 2-7 1-2 1-4 1-7-1-7-6-11-20-6-27 3-4 9-5 13-2z"
        fill="currentColor"
        fillOpacity={0.3}
      />
      <path d="M32 20c4-3 10-2 13 2 5 7 1 21-6 27-3 2-5 2-7 1-2 1-4 1-7-1-7-6-11-20-6-27 3-4 9-5 13-2z" />
      <path d="M32 20c0-6 3-10 8-12" />
      <path d="M33 12c4-4 9-4 11-2-1 4-5 6-11 2z" fill="currentColor" fillOpacity={0.28} />
      <path d="M24 28c-2 3-2 8 0 12" strokeOpacity={0.4} />
    </g>
  ),
  dairy: (
    <g>
      {/* 牛奶盒 */}
      <path d="M20 24l12-8 12 8v26H20z" fill="currentColor" fillOpacity={0.26} />
      <path d="M20 24l12-8 12 8v26H20z" />
      <path d="M20 24l12 6 12-6" />
      <path d="M32 30v20" strokeOpacity={0.45} />
      <path d="M38 10h10v10H38z" fill="currentColor" fillOpacity={0.2} />
      <path d="M24 40c4-3 12-3 16 0" strokeOpacity={0.5} />
    </g>
  ),
  supplement: (
    <g>
      {/* 摇摇杯 */}
      <path d="M22 22h16l3 26c0 3-3 5-6 5H25c-3 0-6-2-6-5z" fill="currentColor" fillOpacity={0.28} />
      <path d="M22 22h16l3 26c0 3-3 5-6 5H25c-3 0-6-2-6-5z" />
      <path d="M21 22h18v6H21z" fill="currentColor" fillOpacity={0.3} />
      <path d="M32 22V14c0-2 2-3 4-3h6" />
      <path d="M38 34c3-1 6 1 6 4s-3 5-6 4" />
      <path d="M25 38c4-2 10-2 14 0" strokeOpacity={0.45} />
    </g>
  ),
};
