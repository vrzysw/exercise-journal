"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ROUTES } from "@/lib/routes";
import { getFoodIndex, scaleMacros } from "@/data/repositories";
import { MEAL_SLOT_LABELS, type Food, type MacroPer100g, type MealSlot } from "@/domain";
import { MacroRow } from "@/features/nutrition";
import { EmptyState, SectionTitle, formatDate } from "./Parts";
import { useDietEntries } from "./useJournal";

/**
 * 饮食日志（本阶段**只读**）。
 *
 * 为什么不做录入：一条可用的饮食记录 = 食物检索 + 份量记忆 + 每日汇总 +
 * 一餐多条目编辑。这四件事凑齐才算闭环，做一半比不做更糟——
 * 用户会开始记，然后发现记不准，然后不再记。
 * 所以这一页只做「展示已有条目 + 说清为什么还不能记」，
 * 录入留到真正要接营养目标那一刻。
 */
export function DietLogPanel() {
  const { items, loading } = useDietEntries();
  const [foods, setFoods] = useState<ReadonlyMap<string, Food> | null>(null);

  useEffect(() => {
    let alive = true;
    void getFoodIndex().then((index) => {
      if (alive) setFoods(index);
    });
    return () => {
      alive = false;
    };
  }, []);

  /** 按日期分组，日期内按餐次顺序排 */
  const days = useMemo(() => {
    const slotOrder: MealSlot[] = [
      "breakfast",
      "lunch",
      "dinner",
      "snack",
      "pre-workout",
      "post-workout",
    ];
    const map = new Map<string, typeof items>();
    for (const entry of items) {
      const list = map.get(entry.date) ?? [];
      map.set(entry.date, [...list, entry]);
    }
    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, entries]) => ({
        date,
        entries: [...entries].sort(
          (a, b) => slotOrder.indexOf(a.slot) - slotOrder.indexOf(b.slot),
        ),
      }));
  }, [items]);

  return (
    <div className="flex flex-col gap-6">
      <div className="border border-accent/30 border-l-2 bg-accent/[0.06] px-4 py-3">
        <p className="text-[11px] leading-relaxed text-ink/80">
          <b className="text-accent">本阶段饮食日志只读。</b>
          下面这些条目是示例数据，用来说明「食物库 + 某天吃了多少克」这个数据形状能跑通。
          真正要能记，还差四件事：
          <span className="text-muted">
            食物检索、份量记忆、一餐多条目编辑、当日汇总对目标
          </span>
          ——做一半比不做更糟，所以先放着。
        </p>
      </div>

      {loading ? (
        <p className="py-8 text-center text-[12px] text-muted/60">读取本地日志…</p>
      ) : days.length === 0 ? (
        <EmptyState
          title="还没有任何饮食条目"
          hint="本阶段没有录入入口。要查食物营养数据请去 /nutrition。"
        />
      ) : (
        days.map((day) => {
          const resolved = day.entries.map((entry) => {
            const food = foods?.get(entry.foodId) ?? null;
            return {
              entry,
              food,
              macros: food ? scaleMacros(food.macrosPer100g, entry.grams) : null,
            };
          });
          const known = resolved.filter(
            (r): r is typeof r & { macros: MacroPer100g } => r.macros !== null,
          );
          // 合计在这里现算：营养值只在 Food 上存一份，日志只存 grams。
          // 不调仓储里的 sumMacros，是因为那是 async（将来可能变成一次查询），
          // 而这里已经在渲染期，纯数字累加没必要等一次 await。
          const dayTotal = known.reduce<MacroPer100g>(
            (acc, r) => ({
              kcal: acc.kcal + r.macros.kcal,
              proteinG: Number((acc.proteinG + r.macros.proteinG).toFixed(1)),
              carbG: Number((acc.carbG + r.macros.carbG).toFixed(1)),
              fatG: Number((acc.fatG + r.macros.fatG).toFixed(1)),
              fiberG: Number(((acc.fiberG ?? 0) + (r.macros.fiberG ?? 0)).toFixed(1)),
            }),
            { kcal: 0, proteinG: 0, carbG: 0, fatG: 0, fiberG: 0 },
          );

          return (
            <section key={day.date} className="flex flex-col gap-3">
              <SectionTitle
                index="01"
                label={formatDate(day.date)}
                en="Day"
                aside={`${day.entries.length} 条`}
              />

              <ul className="flex flex-col divide-y divide-line border-y border-line">
                {resolved.map(({ entry, food, macros }) => (
                  <li key={entry.id} className="flex flex-col gap-1.5 py-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex min-w-0 items-baseline gap-2.5">
                        <span className="shrink-0 border border-line px-1.5 py-0.5 text-[9px] text-muted/70">
                          {MEAL_SLOT_LABELS[entry.slot]}
                        </span>
                        <span className="truncate text-[13px] text-ink">
                          {food ? food.nameZh : "（未知食物）"}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-muted/70">
                          {entry.grams} g
                        </span>
                      </div>
                      {macros && (
                        <span className="shrink-0 font-mono text-[11px] text-muted">
                          {macros.kcal} kcal · 蛋白 {macros.proteinG} g
                        </span>
                      )}
                    </div>
                    {food?.data.verified && (
                      <span className="text-[9px] text-muted/50">
                        营养值来源：{food.data.sourceRef?.label ?? "USDA FoodData Central"}
                      </span>
                    )}
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-baseline gap-3 border border-line bg-surface/30 px-4 py-2.5">
                <span className="text-[11px] font-bold text-ink">当日合计</span>
                <MacroRow macros={dayTotal} unit={null} dense />
              </div>
            </section>
          );
        })
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Link href={ROUTES.nutrition} className="text-[11px] text-accent hover:underline">
          去食物库查营养数据 →
        </Link>
        <span className="text-[10px] text-muted/60">
          营养数值来自 USDA FoodData Central；示例摄入量不代表任何建议，非医疗建议。
        </span>
      </div>
    </div>
  );
}
