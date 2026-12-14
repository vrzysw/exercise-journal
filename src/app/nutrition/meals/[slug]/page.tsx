import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  FOOD_SUITABILITY_LABELS,
  MEAL_SLOT_LABELS,
  type FoodSuitability,
} from "@/domain";
import {
  getMealTemplateBySlug,
  listMealTemplates,
  resolveMealItems,
  sumMacros,
} from "@/data/repositories";
import { MacroRow } from "@/features/nutrition";
import { FoodGlyph } from "@/components/atlas";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

export async function generateStaticParams() {
  const meals = await listMealTemplates();
  return meals.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const meal = await getMealTemplateBySlug(slug);
  return {
    title: meal ? meal.nameZh : "餐食组合",
    description: meal ? `${meal.nameZh}：餐食组合的食材与宏量营养构成。` : "餐食组合",
    ...shareMetadata({
      title: meal ? `${meal.nameZh} · EXERCISE` : "健身用餐 · EXERCISE",
      description: meal ? `${meal.nameZh}：餐食组合的食材与宏量营养构成。` : "餐食组合",
      card: "nutrition",
    }),
  };
}

export default async function MealPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const meal = await getMealTemplateBySlug(slug);
  if (!meal) notFound();

  const items = await resolveMealItems(meal);
  const totals = await sumMacros(items);
  const target = meal.targetKcal;
  const diff = target === null ? null : Math.round(totals.kcal) - target;

  /**
   * 只统计**食材**的适用性，不替整餐下结论。
   * 试过"所有食材都增肌才算增肌餐"，结果高蛋白午餐因为 5g 橄榄油被打成"不适用"——
   * 一餐适不适合你，取决于吃多少、和一天里其它餐怎么配，不是餐本身的属性。
   * 所以这里只如实报数：几项食材标了增肌、几项标了减脂、几项中性。
   */
  const suitCounts: Record<FoodSuitability, number> = {
    "muscle-gain": items.filter((it) => it.food.fitFor.includes("muscle-gain")).length,
    "fat-loss": items.filter((it) => it.food.fitFor.includes("fat-loss")).length,
  };
  const neutralCount = items.filter((it) => it.food.fitFor.length === 0).length;

  return (
    <article className="flex flex-col gap-9">
      <header className="flex flex-col gap-4 border-b border-line pb-8">
        <Link
          href={ROUTES.nutrition}
          className="w-fit font-mono text-[10px] uppercase tracking-[0.14em] text-muted transition-colors hover:text-accent"
        >
          ← 健身用餐 / 餐食组合
        </Link>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[clamp(38px,6vw,64px)] font-extrabold leading-[0.95] tracking-[-0.03em] text-ink">
              {meal.nameZh}
            </h1>
            <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              {meal.slots.map((s) => MEAL_SLOT_LABELS[s]).join(" / ")} · {meal.items.length} 项食材
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["muscle-gain", "fat-loss"] as const).map((s) => (
              <span
                key={s}
                className="border border-accent/40 bg-accent/[0.07] px-2 py-1 font-mono text-[11px] leading-none text-accent"
              >
                {FOOD_SUITABILITY_LABELS[s]} {suitCounts[s]}
              </span>
            ))}
            <span className="border border-line px-2 py-1 font-mono text-[11px] leading-none text-muted">
              中性 {neutralCount}
            </span>
          </div>
        </div>

        <MacroRow macros={totals} unit={null} className="text-[12px]" />
      </header>

      <div className="grid gap-9 lg:grid-cols-[1.35fr_1fr] lg:gap-12">
        {/* 左：组合明细 */}
        <section className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
            <h2 className="text-[13px] font-bold tracking-tight text-ink">
              组合明细 <span className="ml-2 font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-muted">items</span>
            </h2>
            <span className="font-mono text-[10px] text-muted">{items.length} 项</span>
          </div>

          <ul className="flex flex-col divide-y divide-line/70">
            {items.map((it) => (
              <li key={it.food.id} className="flex items-start justify-between gap-4 py-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <FoodGlyph
                    category={it.food.category}
                    size={22}
                    decorative
                    className="mt-0.5 shrink-0 text-muted"
                  />
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold text-ink">{it.food.nameZh}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                      {it.food.nameEn} · {it.food.data.verified ? "USDA" : "示例"}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono text-[12px] text-ink">{it.grams} g</p>
                  <p className="mt-1 font-mono text-[10px] text-muted">
                    {it.macros.kcal} kcal · P{it.macros.proteinG} C{it.macros.carbG} F{it.macros.fatG}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex items-baseline justify-between gap-4 border-t border-accent/30 pt-3">
            <span className="shrink-0 whitespace-nowrap text-[13px] font-bold text-ink">合计</span>
            <MacroRow macros={totals} unit={null} className="text-[12px]" />
          </div>

          <p className="font-mono text-[10px] leading-relaxed text-muted">
            目标 {target ?? "—"} kcal ·{" "}
            {diff === null
              ? "模板还没定目标热量"
              : diff === 0
                ? "实算与目标一致"
                : diff > 0
                  ? `实算比目标多 ${diff} kcal（目标是我写模板时的意图，实算按 USDA 真值加出来）`
                  : `实算比目标少 ${Math.abs(diff)} kcal（目标是我写模板时的意图，实算按 USDA 真值加出来）`}
          </p>
        </section>

        {/* 右：说明 */}
        <aside className="flex flex-col gap-6">
          <section className="flex flex-col gap-2">
            <h2 className="text-[13px] font-bold tracking-tight text-ink">
              这组餐为什么这样配
            </h2>
            <p className="text-[13px] leading-relaxed text-muted">{meal.note}</p>
          </section>

          <p className="border-l-2 border-accent/50 pl-3 text-[12px] leading-relaxed text-muted">
            上面这组数字只统计「哪些食材」带着增肌/减脂标签，不替整餐下结论。一餐适不适合你，取决于吃多少、和一天里其它餐怎么配——那是「配比」问题，不是「这道菜」的属性。
          </p>

          <section className="flex flex-col gap-2 border-t border-line pt-4">
            <h2 className="text-[13px] font-bold tracking-tight text-ink">还没做的</h2>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[12px] leading-relaxed text-muted">
              <li>食物没有单开详情页（200 条食物各自开页会变成一本翻不动的手册），所以这里只列名字与克数。</li>
              <li>没有「按目标热量自动配克数」——那需要你的体重、目标与活动量，属于下一步的事。</li>
              <li>没有替换建议（把米饭换成红薯这种），先让结构立住。</li>
            </ul>
          </section>
        </aside>
      </div>

      <p className="border-l-2 border-accent/60 pl-4 text-[12px] leading-relaxed text-muted">
        以上为示例餐食组合与 USDA 食物成分参考，<span className="text-ink">非医疗建议</span>
        ，也不构成个体化营养方案。有疾病、用药或进食障碍史者请先咨询注册营养师或医生。详见
        <a href={ROUTES.disclaimer} className="mx-1 text-accent underline decoration-accent/40 underline-offset-2">
          免责声明
        </a>
        。
      </p>
    </article>
  );
}
