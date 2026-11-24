import Link from "next/link";
import type { MacroPer100g, MealTemplate } from "@/domain";
import { MEAL_SLOT_LABELS } from "@/domain";
import { ROUTES } from "@/lib/routes";
import { MacroRow } from "./MacroRow";

/**
 * 餐食组合卡片。
 *
 * 合计宏量由调用方算好传进来（仓储的 sumMacros），卡片自己不算：
 * 卡片一旦开始算数，它会和详情页算出两个不同结果。
 *
 * 卡上保留"目标 / 实算"两列：targetKcal 是我写模板时的意图，
 * 实算是按 USDA 真值加出来的。两者不一致就要显示出来，不要偷偷改目标值对齐。
 */
export function MealCard({
  meal,
  totals,
  itemCount,
  className,
}: {
  meal: MealTemplate;
  totals: MacroPer100g;
  itemCount: number;
  className?: string;
}) {
  const target = meal.targetKcal;
  const diff = target === null ? null : Math.round(totals.kcal) - target;
  const diffLabel =
    diff === null
      ? "模板还没定目标热量"
      : diff === 0
        ? "与目标一致"
        : diff > 0
          ? `实算比目标多 ${diff} kcal`
          : `实算比目标少 ${Math.abs(diff)} kcal`;

  return (
    <Link
      href={ROUTES.meal(meal.slug)}
      className={[
        "group flex flex-1 flex-col gap-3 border border-line bg-surface/40 p-4",
        "transition-colors hover:border-accent/60 hover:bg-surface",
        className ?? "",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[16px] font-bold leading-tight tracking-tight text-ink">{meal.nameZh}</h3>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted/70">
            {meal.slots.map((s) => MEAL_SLOT_LABELS[s]).join(" / ")} · {itemCount} 项食材
          </p>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-muted/70" aria-hidden>
          →
        </span>
      </div>

      <MacroRow macros={totals} unit={null} />

      <div className="mt-auto flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line/60 pt-2 font-mono text-[10px]">
        <span className="text-muted/60">
          目标 <span className="text-ink/80">{target ?? "—"}</span> kcal
        </span>
        <span className={diff === 0 || diff === null ? "text-muted/60" : "text-accent/90"}>{diffLabel}</span>
      </div>
    </Link>
  );
}
