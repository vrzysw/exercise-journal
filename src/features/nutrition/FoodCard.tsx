import type { Food } from "@/domain";
import { FOOD_CATEGORY_LABELS, FOOD_SUITABILITY_LABELS, FOOD_SUITABILITY_NOTE } from "@/domain";
import { MacroRow } from "./MacroRow";
import { FoodIllustration } from "@/components/atlas";

/**
 * 食物卡片。
 *
 * 关键设计：**来源徽标和适用性徽标必须同时可见**。
 * 用户明确要求"数据必须来自官方认可来源"，所以每一张卡片都要能当场回答
 * "这个数字哪来的"——而不是只在页脚写一句"数据仅供参考"。
 */
export function FoodCard({ food, className }: { food: Food; className?: string }) {
  const verified = food.data.verified;

  return (
    <article
      className={[
        "flex flex-1 flex-col gap-3 border border-line bg-surface/40 p-4",
        "transition-colors hover:border-accent/50",
        className ?? "",
      ].join(" ")}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="flex size-14 shrink-0 items-center justify-center border border-line bg-surface/60 text-ink"
            data-food-art={food.category}
          >
            <FoodIllustration
              category={food.category}
              slug={food.slug}
              nameZh={food.nameZh}
              size={44}
              className="opacity-90"
            />
          </span>
          <div className="min-w-0">
            <h3 className="text-[16px] font-bold leading-tight tracking-tight text-ink">
              {food.nameZh}
            </h3>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              {food.nameEn ?? "—"} · {FOOD_CATEGORY_LABELS[food.category]}
            </p>
          </div>
        </div>
        <span
          className={[
            "shrink-0 border px-1.5 py-0.5 font-mono text-[9px] uppercase leading-none tracking-[0.08em]",
            verified ? "border-accent/40 text-accent" : "border-line text-muted",
          ].join(" ")}
          title={
            verified
              ? (food.data.sourceRef?.label ?? "已核对来源")
              : "尚未接入官方数据库，数字仅用于占位"
          }
        >
          {verified ? "USDA" : "示例"}
        </span>
      </div>

      <MacroRow macros={food.macrosPer100g} unit="g" />

      <div className="mt-auto flex flex-wrap items-center gap-1.5">
        {food.fitFor.length === 0 ? (
          <span
            className="border border-line px-1.5 py-0.5 text-[10px] leading-none text-muted"
            title="纯脂肪类食材：既不靠蛋白取胜，也不靠低热量取胜"
          >
            中性食材
          </span>
        ) : (
          food.fitFor.map((f) => (
            <span
              key={f}
              className="border border-accent/30 bg-accent/[0.07] px-1.5 py-0.5 text-[10px] leading-none text-accent"
              title={FOOD_SUITABILITY_NOTE[f]}
            >
              {FOOD_SUITABILITY_LABELS[f]}
            </span>
          ))
        )}
        <span className="font-mono text-[10px] text-muted">{food.servingLabel}</span>
      </div>

      {food.fitForNote && (
        <p className="border-t border-line/60 pt-2 text-[11px] leading-relaxed text-muted">
          {food.fitForNote}
        </p>
      )}
    </article>
  );
}
