import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataStatus } from "@/components/ui/DataStatus";
import { FilterRow } from "@/components/ui/FilterRow";
import { SearchField, withoutQuery } from "@/components/ui/SearchField";
import { matchesCoarse } from "@/lib/library-search";
import { FoodCard, MealCard } from "@/features/nutrition";
import {
  FOOD_CATEGORY_LABELS,
  FOOD_SUITABILITY_LABELS,
  MEAL_SLOT_LABELS,
  matchesMacroFilter,
  type FoodCategory,
  type FoodSuitability,
  type MealSlot,
} from "@/domain";
import {
  listFoods,
  listMealTemplates,
  resolveMealItems,
  sumMacros,
} from "@/data/repositories";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

const NUTRITION_DESCRIPTION =
  "200 条食物与 20 组餐食：宏量营养素清晰可读，每条食物都能追溯到 USDA 条目。";

export const metadata: Metadata = {
  title: "健身用餐",
  description: NUTRITION_DESCRIPTION,
  ...shareMetadata({ title: "健身用餐 · EXERCISE", description: NUTRITION_DESCRIPTION, card: "nutrition" }),
};

const isSlot = (v?: string): v is MealSlot => Boolean(v) && v! in MEAL_SLOT_LABELS;
const isCategory = (v?: string): v is FoodCategory => Boolean(v) && v! in FOOD_CATEGORY_LABELS;
const isFit = (v?: string): v is FoodSuitability | "neutral" =>
  v === "neutral" || (Boolean(v) && v! in FOOD_SUITABILITY_LABELS);

export default async function NutritionPage({
  searchParams,
}: {
  searchParams: Promise<{
    slot?: string;
    category?: string;
    fit?: string;
    minProtein?: string;
    maxKcal?: string;
    q?: string;
    show?: string;
  }>;
}) {
  const sp = await searchParams;
  const slot = isSlot(sp.slot) ? sp.slot : undefined;
  const category = isCategory(sp.category) ? sp.category : undefined;
  const fit = isFit(sp.fit) ? sp.fit : undefined;
  const q = (sp.q ?? "").trim();

  // 反查条件：只接受有限非负数，别的一律当没填（不报错、不 silently 变 0）
  const positive = (raw?: string): number | undefined => {
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  const minProtein = positive(sp.minProtein);
  const maxKcal = positive(sp.maxKcal);
  const macroFilter = { minProteinPer100g: minProtein, maxKcalPer100g: maxKcal };
  const macroActive = minProtein !== undefined || maxKcal !== undefined;

  const [allFoods, allMeals] = await Promise.all([listFoods(), listMealTemplates()]);

  const foods = allFoods.filter(
    (f) =>
      matchesCoarse(
        q,
        [f.nameZh, f.nameEn, f.slug],
        [
          FOOD_CATEGORY_LABELS[f.category],
          ...f.fitFor.map((x) => FOOD_SUITABILITY_LABELS[x]),
        ],
      ) &&
      (!category || f.category === category) &&
      (!fit || (fit === "neutral" ? f.fitFor.length === 0 : f.fitFor.includes(fit))) &&
      matchesMacroFilter(f, macroFilter),
  );
  const meals = allMeals.filter(
    (m) =>
      (!slot || m.slots.includes(slot)) &&
      matchesCoarse(q, [m.nameZh, m.slug], m.slots.map((x) => MEAL_SLOT_LABELS[x])),
  );

  const showCount = Math.max(24, Number.parseInt(sp.show ?? "", 10) || 24);
  const shownFoods = foods.slice(0, showCount);
  const moreParams = new URLSearchParams();
  if (slot) moreParams.set("slot", slot);
  if (category) moreParams.set("category", category);
  if (fit) moreParams.set("fit", fit);
  if (q) moreParams.set("q", q);
  if (sp.minProtein) moreParams.set("minProtein", sp.minProtein);
  if (sp.maxKcal) moreParams.set("maxKcal", sp.maxKcal);
  moreParams.set("show", String(showCount + 24));
  const moreFoodsHref = `${ROUTES.nutrition}?${moreParams.toString()}`;

  const mealTotals = await Promise.all(
    meals.map(async (m) => {
      const items = await resolveMealItems(m);
      return sumMacros(items);
    }),
  );

  const verified = allFoods.filter((f) => f.data.verified).length;
  const gainCount = allFoods.filter((f) => f.fitFor.includes("muscle-gain")).length;
  const lossCount = allFoods.filter((f) => f.fitFor.includes("fat-loss")).length;
  const neutralCount = allFoods.filter((f) => f.fitFor.length === 0).length;

  const hasFilter = Boolean(slot || category || fit || macroActive || q);

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        index="03"
        kicker="Nutrition"
        title="健身用餐"
        titleEn="Nutrition"
        description="按名称或类别搜索食物与餐食；营养数据来自 USDA。"
      />

      <SearchField
        action={ROUTES.nutrition}
        query={q}
        placeholder="搜食物或餐食：鸡胸 / 燕麦 / 早餐…"
        clearHref={withoutQuery(ROUTES.nutrition, {
          slot,
          category,
          fit,
          minProtein: sp.minProtein,
          maxKcal: sp.maxKcal,
          q,
        })}
        hidden={{
          slot,
          category,
          fit,
          minProtein: sp.minProtein,
          maxKcal: sp.maxKcal,
        }}
      />

      <DataStatus
        items={[
          { label: "条食物", value: allFoods.length },
          { label: "条 USDA 可追溯", value: `${verified}/${allFoods.length}` },
          { label: "套餐食组合", value: allMeals.length },
          { label: "条标增肌", value: gainCount },
          { label: "条标减脂", value: lossCount },
          { label: "条中性食材", value: neutralCount },
        ]}
      />

      <section aria-label="筛选" className="divide-y divide-line border-y border-line">
        <FilterRow
          label="Slot 餐次"
          param="slot"
          basePath={ROUTES.nutrition}
          current={slot ?? null}
          query={{ category, fit, q }}
          options={Object.entries(MEAL_SLOT_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterRow
          label="Category 类别"
          param="category"
          basePath={ROUTES.nutrition}
          current={category ?? null}
          query={{ slot, fit, q }}
          options={Object.entries(FOOD_CATEGORY_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterRow
          label="Fit 适用性"
          param="fit"
          basePath={ROUTES.nutrition}
          current={fit ?? null}
          query={{ slot, category, q }}
          options={[
            ...Object.entries(FOOD_SUITABILITY_LABELS).map(([value, label]) => ({ value, label })),
            { value: "neutral", label: "中性" },
          ]}
        />
      </section>

      {/* 按营养素反查：条件全在 URL 上，刷新、分享、后退都不丢。 */}
      <form
        action={ROUTES.nutrition}
        method="get"
        aria-label="按营养素反查食物"
        className="flex flex-wrap items-end gap-3 border border-line p-4"
        data-macro-filter
      >
        {slot && <input type="hidden" name="slot" value={slot} />}
        {category && <input type="hidden" name="category" value={category} />}
        {fit && <input type="hidden" name="fit" value={fit} />}
        {q && <input type="hidden" name="q" value={q} />}
        <label htmlFor="minProtein" className="flex flex-col gap-1 text-[11px] text-muted">
          蛋白 ≥（g / 100g）
          <input
            id="minProtein"
            name="minProtein"
            type="number"
            min={0}
            step="0.1"
            inputMode="decimal"
            defaultValue={minProtein ?? ""}
            placeholder="20"
            className="w-28 border border-line bg-transparent px-2 py-1.5 font-mono text-[13px] text-ink placeholder:text-muted"
          />
        </label>
        <label htmlFor="maxKcal" className="flex flex-col gap-1 text-[11px] text-muted">
          热量 ≤（kcal / 100g）
          <input
            id="maxKcal"
            name="maxKcal"
            type="number"
            min={0}
            step="1"
            inputMode="numeric"
            defaultValue={maxKcal ?? ""}
            placeholder="150"
            className="w-28 border border-line bg-transparent px-2 py-1.5 font-mono text-[13px] text-ink placeholder:text-muted"
          />
        </label>
        <button
          type="submit"
          aria-label="按这个条件反查"
          className="tap border border-accent bg-accent px-3 py-1.5 text-[12px] font-bold text-[rgb(var(--accent-ink))]"
        >
          反查
        </button>
        {macroActive && (
          <a
            href={withoutQuery(ROUTES.nutrition, { slot, category, fit, q })}
            className="tap border border-line px-3 py-1.5 text-[12px] text-muted hover:text-accent"
          >
            清掉反查条件
          </a>
        )}
        {macroActive && (
          <p data-macro-active className="w-full font-mono text-[11px] text-muted">
            {[
              minProtein !== undefined ? `蛋白 ≥ ${minProtein}g` : null,
              maxKcal !== undefined ? `热量 ≤ ${maxKcal}kcal` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </form>

      {/* 餐食组合 */}
      {meals.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
            <h2 className="text-[15px] font-bold tracking-tight text-ink">
              餐食组合 <span className="ml-2 font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-muted">meals</span>
            </h2>
            <span className="font-mono text-[10px] text-muted">{meals.length} 组</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {meals.map((m, i) => (
              <MealCard key={m.id} meal={m} totals={mealTotals[i]} itemCount={m.items.length} />
            ))}
          </div>
        </section>
      )}

      {/* 食物库 */}
      {foods.length > 0 && (
        <section className="flex flex-col gap-4" data-food-total={foods.length}>
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
            <h2 className="text-[15px] font-bold tracking-tight text-ink">
              食物库 <span className="ml-2 font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-muted">foods</span>
            </h2>
            <span className="font-mono text-[10px] text-muted" data-food-count>
              {foods.length} / {allFoods.length} 条
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-food-grid>
            {shownFoods.map((f) => (
              <FoodCard key={f.id} food={f} />
            ))}
          </div>
          {shownFoods.length < foods.length && (
            <div className="flex justify-center pt-1">
              <Link
                href={moreFoodsHref}
                className="border border-line px-4 py-2 text-[12px] text-ink transition-colors hover:border-accent hover:text-accent"
              >
                再看 24 条（还有 {foods.length - shownFoods.length} 条）
              </Link>
            </div>
          )}
        </section>
      )}

      {hasFilter && foods.length === 0 && meals.length === 0 && (
        <div className="border border-dashed border-line p-6">
          <p className="text-[15px] text-ink">没有匹配的内容。</p>
          <p className="mt-1 text-[13px] text-muted">
            换个关键词，或
            <Link href={ROUTES.nutrition} className="ml-1 text-accent underline underline-offset-4">
              清除条件
            </Link>
            。
          </p>
        </div>
      )}

      <p className="border-l-2 border-accent/60 pl-4 text-[12px] leading-relaxed text-muted">
        营养数值来自 USDA FoodData Central，为食物成分参考，<span className="text-ink">非医疗建议</span>。
        详见
        <a href={ROUTES.disclaimer} className="mx-1 text-accent underline decoration-accent/40 underline-offset-2">
          免责声明
        </a>
        。
      </p>
    </div>
  );
}
