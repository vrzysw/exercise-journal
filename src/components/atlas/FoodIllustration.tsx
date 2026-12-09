import type { ReactElement } from "react";
import type { FoodCategory } from "@/domain";

/**
 * 食物参考插画：按「类别」给底色、按「具体食材」给形状（2026-12-09）。
 *
 * 为什么不是照片：照片要逐张授权 + 落盘 + 体积；自绘 SVG 零外链、离线可看、
 * 深色底换 `text-accent` 就能变色。用户 2026-12-09 选的就是这条。
 *
 * 两级：`pickFoodVariant()` 先按 slug 关键词挑具体形状（鸡腿 / 鱼 / 蛋 / 面 / 香蕉…），
 * 挑不到就退回类别默认（碗、苹果、奶盒…）。所有形状共用一个 64×64 坐标系，
 * 描边 1.9、填充用 currentColor 的三段透明度。
 */
export type FoodIllustrationProps = {
  category: FoodCategory;
  /** 用来挑具体形状，如 "banana" / "salmon" / "whole-egg" */
  slug?: string;
  nameZh?: string;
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

type Variant =
  | "drumstick"
  | "fish"
  | "egg"
  | "bowl"
  | "noodle"
  | "bread"
  | "potato"
  | "avocado"
  | "nut"
  | "oil"
  | "broccoli"
  | "leaf"
  | "tomato"
  | "apple"
  | "banana"
  | "grape"
  | "carton"
  | "yogurt"
  | "cheese"
  | "shaker"
  | "jar";

const DEFAULT_VARIANT: Record<FoodCategory, Variant> = {
  protein: "drumstick",
  carb: "bowl",
  fat: "avocado",
  vegetable: "broccoli",
  fruit: "apple",
  dairy: "carton",
  supplement: "shaker",
};

/** slug 关键词 → 具体形状；从上到下第一个命中生效 */
const RULES: Array<[RegExp, Variant]> = [
  [/egg|yolk|白蛋|蛋/, "egg"],
  [/salmon|tuna|fish|cod|shrimp|prawn|鱼|虾/, "fish"],
  [/oat|muesli|燕麦/, "potato"],
  [/noodle|pasta|ramen|spaghetti|面/, "noodle"],
  [/bread|toast|bagel|croissant|面包|吐司/, "bread"],
  [/potato|yam|红薯|土豆|山药/, "potato"],
  [/banana|香蕉/, "banana"],
  [/grape|berry|berries|blueberry|strawberry|葡萄|莓/, "grape"],
  [/yogurt|yoghurt|酸奶/, "yogurt"],
  [/cheese|奶酪|芝士/, "cheese"],
  [/almond|walnut|peanut|cashew|nut|坚果|核桃|杏仁/, "nut"],
  [/oil|butter|oilive|橄榄油|牛油|黄油/, "oil"],
  [/spinach|lettuce|kale|leaf|cabbage|菠菜|生菜|叶/, "leaf"],
  [/tomato|番茄|西红柿/, "tomato"],
  [/whey|creatine|powder|casein|protein-powder|乳清|肌酸|蛋白粉/, "jar"],
];

export function pickFoodVariant(category: FoodCategory, slug?: string, nameZh?: string): Variant {
  const haystack = `${slug ?? ""} ${nameZh ?? ""}`.toLowerCase();
  for (const [pattern, variant] of RULES) {
    if (pattern.test(haystack)) return variant;
  }
  return DEFAULT_VARIANT[category];
}

const S = 64;

const VARIANTS: Record<Variant, ReactElement> = {
  drumstick: (
    <g>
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
  fish: (
    <g transform="translate(0 3)">
      <path d="M12 32c8-11 22-14 32-8 4 2 7 5 8 8-1 3-4 6-8 8-10 6-24 3-32-8z" fill="currentColor" fillOpacity={0.28} />
      <path d="M12 32c8-11 22-14 32-8 4 2 7 5 8 8-1 3-4 6-8 8-10 6-24 3-32-8z" />
      <path d="M12 32L4 22v20z" fill="currentColor" fillOpacity={0.2} />
      <circle cx="44" cy="29" r="1.8" fill="currentColor" stroke="none" />
    </g>
  ),
  egg: (
    <g>
      <path d="M22 46c-7 0-12-6-12-14 0-10 7-20 12-20s12 10 12 20c0 8-5 14-12 14z" fill="currentColor" fillOpacity={0.24} />
      <path d="M22 46c-7 0-12-6-12-14 0-10 7-20 12-20s12 10 12 20c0 8-5 14-12 14z" />
      <ellipse cx="46" cy="40" rx="9" ry="7" fill="currentColor" fillOpacity={0.26} />
      <circle cx="46" cy="40" r="3.4" fill="currentColor" fillOpacity={0.55} stroke="none" />
    </g>
  ),
  bowl: (
    <g>
      <path d="M13 31h38c-1 9-8 16-19 16s-18-7-19-16z" fill="currentColor" fillOpacity={0.32} />
      <path d="M13 31h38c-1 9-8 16-19 16s-18-7-19-16z" />
      <path d="M18 27c4-4 10-6 14-6s10 2 14 6" />
      <path d="M21 22l3-5M32 20v-6M43 22l-3-5" strokeOpacity={0.5} />
    </g>
  ),
  noodle: (
    <g>
      <path d="M14 32h36c-1 9-8 15-18 15s-17-6-18-15z" fill="currentColor" fillOpacity={0.3} />
      <path d="M14 32h36c-1 9-8 15-18 15s-17-6-18-15z" />
      <path d="M20 27c3-5 7-8 12-8s9 3 12 8" />
      <path d="M22 28c2-3 5-5 10-5M34 23c5 0 8 2 10 5" strokeOpacity={0.6} />
    </g>
  ),
  bread: (
    <g>
      <path d="M12 34c0-9 6-14 20-14s20 5 20 14v8c0 4-3 6-7 6H19c-4 0-7-2-7-6z" fill="currentColor" fillOpacity={0.26} />
      <path d="M12 34c0-9 6-14 20-14s20 5 20 14v8c0 4-3 6-7 6H19c-4 0-7-2-7-6z" />
      <path d="M20 26c3-2 6-3 9-3M34 23c4 0 8 1 11 4" strokeOpacity={0.55} />
    </g>
  ),
  potato: (
    <g>
      <path d="M32 18c10-4 20 3 20 14 0 10-8 16-18 16-9 0-17-5-17-15 0-6 4-11 8-13 2-1 4-2 7-2z" fill="currentColor" fillOpacity={0.26} />
      <path d="M32 18c10-4 20 3 20 14 0 10-8 16-18 16-9 0-17-5-17-15 0-6 4-11 8-13 2-1 4-2 7-2z" />
      <circle cx="28" cy="30" r="1.6" fill="currentColor" stroke="none" opacity={0.6} />
      <circle cx="38" cy="36" r="1.6" fill="currentColor" stroke="none" opacity={0.6} />
    </g>
  ),
  avocado: (
    <g>
      <path d="M32 14c8 0 14 9 14 20 0 10-6 16-14 16s-14-6-14-16c0-11 6-20 14-20z" fill="currentColor" fillOpacity={0.26} />
      <path d="M32 14c8 0 14 9 14 20 0 10-6 16-14 16s-14-6-14-16c0-11 6-20 14-20z" />
      <circle cx="32" cy="38" r="5" fill="currentColor" fillOpacity={0.45} />
    </g>
  ),
  nut: (
    <g>
      <path d="M22 40c-6-6-6-16 0-22 6-5 16-5 21 2 5 7 3 17-4 22-6 4-13 3-17-2z" fill="currentColor" fillOpacity={0.22} />
      <path d="M22 40c-6-6-6-16 0-22 6-5 16-5 21 2 5 7 3 17-4 22-6 4-13 3-17-2z" />
      <path d="M30 20c-3 6-3 15 2 20l-8 8" strokeOpacity={0.6} />
    </g>
  ),
  oil: (
    <g>
      <path d="M26 14h10v6l5 6v22c0 3-2 5-5 5H26c-3 0-5-2-5-5V26l5-6z" fill="currentColor" fillOpacity={0.2} />
      <path d="M26 14h10v6l5 6v22c0 3-2 5-5 5H26c-3 0-5-2-5-5V26l5-6z" />
      <path d="M25 36h14" strokeOpacity={0.5} />
      <path d="M29 42c1 2 3 2 4 0" strokeOpacity={0.6} />
    </g>
  ),
  broccoli: (
    <g>
      <circle cx="24" cy="24" r="8" fill="currentColor" fillOpacity={0.32} />
      <circle cx="38" cy="21" r="7" fill="currentColor" fillOpacity={0.32} />
      <circle cx="45" cy="31" r="6.5" fill="currentColor" fillOpacity={0.32} />
      <circle cx="24" cy="24" r="8" />
      <circle cx="38" cy="21" r="7" />
      <circle cx="45" cy="31" r="6.5" />
      <path d="M32 30c-2 8-3 12-1 18M32 30c0-4-1-6-2-8" />
    </g>
  ),
  leaf: (
    <g>
      <path d="M32 12c12 4 18 12 18 22 0 10-8 18-18 18S14 44 14 34c0-10 6-18 18-22z" fill="currentColor" fillOpacity={0.24} />
      <path d="M32 12c12 4 18 12 18 22 0 10-8 18-18 18S14 44 14 34c0-10 6-18 18-22z" />
      <path d="M32 16v34M32 30l-8-6M32 38l9-7" strokeOpacity={0.55} />
    </g>
  ),
  tomato: (
    <g>
      <circle cx="32" cy="36" r="16" fill="currentColor" fillOpacity={0.3} />
      <circle cx="32" cy="36" r="16" />
      <path d="M32 20v-6M32 16c-4-3-8-3-10-1M32 16c4-3 8-3 10-1" strokeOpacity={0.7} />
      <path d="M32 22c-2 3-5 4-8 4M32 22c2 3 5 4 8 4" strokeOpacity={0.4} />
    </g>
  ),
  apple: (
    <g>
      <path d="M32 24c-4-4-11-5-16 0-6 6-5 18 2 24 4 4 9 4 14 2 5 2 10 2 14-2 7-6 8-18 2-24-5-5-12-4-16 0z" fill="currentColor" fillOpacity={0.28} />
      <path d="M32 24c-4-4-11-5-16 0-6 6-5 18 2 24 4 4 9 4 14 2 5 2 10 2 14-2 7-6 8-18 2-24-5-5-12-4-16 0z" />
      <path d="M32 24c0-6 2-10 6-12" />
      <path d="M38 13c4-2 7 0 8 3-3 2-6 1-8-3z" fill="currentColor" fillOpacity={0.28} />
    </g>
  ),
  banana: (
    <g>
      <path d="M18 22c2 16 12 26 28 28 3 0 5-2 4-5-4-14-14-24-27-26-3-1-5 0-5 3z" fill="currentColor" fillOpacity={0.32} />
      <path d="M18 22c2 16 12 26 28 28 3 0 5-2 4-5-4-14-14-24-27-26-3-1-5 0-5 3z" />
      <path d="M20 20l-4-6" strokeWidth={3} strokeOpacity={0.6} />
    </g>
  ),
  grape: (
    <g>
      <circle cx="26" cy="26" r="6" fill="currentColor" fillOpacity={0.28} />
      <circle cx="38" cy="26" r="6" fill="currentColor" fillOpacity={0.28} />
      <circle cx="32" cy="36" r="6" fill="currentColor" fillOpacity={0.28} />
      <circle cx="24" cy="38" r="5" fill="currentColor" fillOpacity={0.28} />
      <circle cx="40" cy="38" r="5" fill="currentColor" fillOpacity={0.28} />
      <circle cx="26" cy="26" r="6" />
      <circle cx="38" cy="26" r="6" />
      <circle cx="32" cy="36" r="6" />
      <circle cx="24" cy="38" r="5" />
      <circle cx="40" cy="38" r="5" />
      <path d="M32 20c0-5 3-8 7-9" />
    </g>
  ),
  carton: (
    <g>
      <path d="M22 18l10-6 10 6v26l-10 6-10-6z" fill="currentColor" fillOpacity={0.2} />
      <path d="M22 18l10-6 10 6v26l-10 6-10-6z" />
      <path d="M22 18l10 6 10-6M32 24v26" strokeOpacity={0.55} />
      <path d="M22 18l-4-4h28l-4 4" />
    </g>
  ),
  yogurt: (
    <g>
      <path d="M18 24h28l-3 22c0 3-2 4-5 4H26c-3 0-5-1-5-4z" fill="currentColor" fillOpacity={0.2} />
      <path d="M18 24h28l-3 22c0 3-2 4-5 4H26c-3 0-5-1-5-4z" />
      <rect x="16" y="18" width="32" height="7" rx="2" fill="currentColor" fillOpacity={0.3} />
      <rect x="16" y="18" width="32" height="7" rx="2" />
      <path d="M28 36h8" strokeOpacity={0.45} />
    </g>
  ),
  cheese: (
    <g>
      <path d="M16 42V30L48 18v22c0 2-2 4-4 4H20c-2 0-4-1-4-2z" fill="currentColor" fillOpacity={0.24} />
      <path d="M16 42V30L48 18v22c0 2-2 4-4 4H20c-2 0-4-1-4-2z" />
      <circle cx="28" cy="36" r="2.2" fill="currentColor" stroke="none" opacity={0.5} />
      <circle cx="40" cy="32" r="2.2" fill="currentColor" stroke="none" opacity={0.5} />
      <circle cx="34" cy="42" r="1.8" fill="currentColor" stroke="none" opacity={0.5} />
    </g>
  ),
  shaker: (
    <g>
      <path d="M22 24h20l-2 24c0 3-3 5-8 5s-8-2-8-5z" fill="currentColor" fillOpacity={0.22} />
      <path d="M22 24h20l-2 24c0 3-3 5-8 5s-8-2-8-5z" />
      <rect x="20" y="15" width="24" height="9" rx="2" fill="currentColor" fillOpacity={0.3} />
      <rect x="20" y="15" width="24" height="9" rx="2" />
      <path d="M27 38h10" strokeOpacity={0.5} />
    </g>
  ),
  jar: (
    <g>
      <path d="M22 22h20v24c0 4-3 6-10 6s-10-2-10-6z" fill="currentColor" fillOpacity={0.2} />
      <path d="M22 22h20v24c0 4-3 6-10 6s-10-2-10-6z" />
      <rect x="20" y="13" width="24" height="8" rx="2" fill="currentColor" fillOpacity={0.3} />
      <rect x="20" y="13" width="24" height="8" rx="2" />
      <path d="M27 34h10M27 40h10" strokeOpacity={0.45} />
    </g>
  ),
};

export function FoodIllustration({
  category,
  slug,
  nameZh,
  size = 56,
  decorative = true,
  className,
}: FoodIllustrationProps) {
  const variant = pickFoodVariant(category, slug, nameZh);
  const label = `食物参考图：${nameZh ?? CATEGORY_LABELS[category]}`;
  return (
    <svg
      viewBox={`0 0 ${S} ${S}`}
      width={size}
      height={size}
      className={className}
      data-food-illustration={variant}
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
      {VARIANTS[variant]}
    </svg>
  );
}
