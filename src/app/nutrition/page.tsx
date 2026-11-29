import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { DataStatus } from "@/components/ui/DataStatus";
import { FilterRow } from "@/components/ui/FilterRow";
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

export const metadata: Metadata = { title: "健身用餐" };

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
  }>;
}) {
  const sp = await searchParams;
  const slot = isSlot(sp.slot) ? sp.slot : undefined;
  const category = isCategory(sp.category) ? sp.category : undefined;
  const fit = isFit(sp.fit) ? sp.fit : undefined;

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
      (!category || f.category === category) &&
      (!fit || (fit === "neutral" ? f.fitFor.length === 0 : f.fitFor.includes(fit))) &&
      matchesMacroFilter(f, macroFilter),
  );
  const meals = allMeals.filter((m) => !slot || m.slots.includes(slot));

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

  const emptyHints: string[] = [];
  if (meals.length === 0) emptyHints.push("这个餐次下还没有餐食组合——现有 20 组按四档目标 × 五个餐位组织，覆盖早餐/午餐/晚餐/练前/练后。");
  if (foods.length === 0) {
    emptyHints.push(
      macroActive
        ? "没有食物能同时满足这几个条件——把蛋白要求降一点、或热量上限提高一点再试。数字口径是每 100g。"
        : "这个「类别 × 适用性」组合下没有食物。这是内容缺口，不是筛选写错了。",
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        index="03"
        kicker="Nutrition"
        title="健身用餐"
        titleEn="Nutrition"
        description="三层结构：餐次（mealSlot）→ 食物（food）→ 餐食组合（mealTemplate）。宏量按克数记录，营养数字全部来自 USDA FoodData Central。"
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
        note="每条食物都带 fdcId 与官方英文条目名，卡片右上角显示来源徽标；中性食材（橄榄油、米饭、燕麦干重）不硬塞进增肌/减脂任一栏。"
      />

      <section aria-label="筛选" className="divide-y divide-line border-y border-line">
        <FilterRow
          label="Slot 餐次"
          param="slot"
          basePath={ROUTES.nutrition}
          current={slot ?? null}
          query={{ category, fit }}
          options={Object.entries(MEAL_SLOT_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterRow
          label="Category 类别"
          param="category"
          basePath={ROUTES.nutrition}
          current={category ?? null}
          query={{ slot, fit }}
          options={Object.entries(FOOD_CATEGORY_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterRow
          label="Fit 适用性"
          param="fit"
          basePath={ROUTES.nutrition}
          current={fit ?? null}
          query={{ slot, category }}
          options={[
            ...Object.entries(FOOD_SUITABILITY_LABELS).map(([value, label]) => ({ value, label })),
            { value: "neutral", label: "中性" },
          ]}
        />
      </section>

      {/* 按营养素反查（先做前端筛选：200 条这个量级不需要服务端索引）。
          条件全在 URL 上：刷新、分享链接、后退都不会丢。 */}
      <form
        action={ROUTES.nutrition}
        method="get"
        aria-label="按营养素反查食物"
        className="flex flex-wrap items-end gap-4 border border-line p-4"
        data-macro-filter
      >
        {slot && <input type="hidden" name="slot" value={slot} />}
        {category && <input type="hidden" name="category" value={category} />}
        {fit && <input type="hidden" name="fit" value={fit} />}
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
          className="tap border border-accent bg-accent px-3 py-1.5 text-[12px] font-bold text-[rgb(var(--accent-ink))]"
        >
          按这个条件反查
        </button>
        {macroActive && (
          <a
            href={ROUTES.nutrition}
            className="tap border border-line px-3 py-1.5 text-[12px] text-muted hover:text-accent"
          >
            清掉反查条件
          </a>
        )}
        <p className="w-full text-[11px] leading-relaxed text-muted">
          都是每 100g 的口径，和卡片上的数字一致；两个条件同时填就是「且」。
          {macroActive && (
            <span className="text-accent" data-macro-active>
              {" "}
              当前：{minProtein !== undefined ? `蛋白 ≥ ${minProtein}g` : ""}
              {minProtein !== undefined && maxKcal !== undefined ? " · " : ""}
              {maxKcal !== undefined ? `热量 ≤ ${maxKcal}kcal` : ""}
            </span>
          )}
        </p>
      </form>

      {/* 餐食组合 */}
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
          <h2 className="text-[15px] font-bold tracking-tight text-ink">
            餐食组合 <span className="ml-2 font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-muted">meals</span>
          </h2>
          <span className="font-mono text-[10px] text-muted">{meals.length} 组</span>
        </div>
        {meals.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {meals.map((m, i) => (
              <MealCard key={m.id} meal={m} totals={mealTotals[i]} itemCount={m.items.length} />
            ))}
          </div>
        ) : null}
      </section>

      {/* 食物库 */}
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
          <h2 className="text-[15px] font-bold tracking-tight text-ink">
            食物库 <span className="ml-2 font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-muted">foods</span>
          </h2>
          <span className="font-mono text-[10px] text-muted">
            {foods.length} / {allFoods.length} 条
          </span>
        </div>
        {foods.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-food-grid>
            {foods.map((f) => (
              <FoodCard key={f.id} food={f} />
            ))}
          </div>
        ) : null}
      </section>

      {emptyHints.length > 0 && (
        <div className="border border-dashed border-line p-5">
          <p className="text-[14px] font-bold text-ink">这个组合下没有内容。</p>
          <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-[12px] leading-relaxed text-muted">
            {emptyHints.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </div>
      )}

      {/* 数据来源 */}
      <section className="border border-line bg-surface/30 p-5">
        <h2 className="text-[13px] font-bold tracking-tight text-ink">
          数据来源 <span className="ml-2 font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-muted">provenance</span>
        </h2>
        <div className="mt-3 flex flex-col gap-2 text-[12px] leading-relaxed text-muted">
          <p>
            全部营养数值取自 <span className="text-ink">USDA FoodData Central</span>
            ：13 条来自 SR Legacy（USDA 历史实验室实测值），鸡胸肉 1 条来自 Foundation
            #2646170（生重口径）。每条都做了 fdcId 溯源，抽取脚本与结果见
            <span className="text-ink"> scripts/usda-csv.mjs</span> 与
            <span className="text-ink"> docs/usda-report.json</span>。
          </p>
          <p>
            增肌 / 减脂标签由规则算出，不是拍脑袋：增肌＝蛋白密度 ≥9g/100kcal；减脂＝热量 ≤120kcal，或蛋白密度 ≥8 且 ≤200kcal，或纤维 ≥3g 且 ≤200kcal。
            <span className="text-ink"> scripts/check-data.mjs</span> 会反向复核标签与数字是否一致。
          </p>
          <p>
            食物没有单开详情页：200 条食物各自开一页，翻起来比筛选更累，卡片上的信息已经够用（名称、份量、每 100g 宏量、可追溯的 FDC 条目名）。等有「按食物看能配进哪些餐食」这类反向查询需求时再开页。
          </p>
        </div>
      </section>

      <p className="border-l-2 border-accent/60 pl-4 text-[12px] leading-relaxed text-muted">
        以上营养数值为食物成分参考，<span className="text-ink">非医疗建议</span>
        。个体需求、疾病与用药会显著影响饮食方案，制定配餐前请咨询注册营养师或医生。详见
        <a href={ROUTES.disclaimer} className="mx-1 text-accent underline decoration-accent/40 underline-offset-2">
          免责声明
        </a>
        。
      </p>
    </div>
  );
}
