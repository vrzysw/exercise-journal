"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ROUTES } from "@/lib/routes";
import {
  createDietEntry,
  deleteDietEntry,
  getFoodIndex,
  listDietEntriesPage,
  restoreDietEntry,
  scaleMacros,
} from "@/data/repositories";
import {
  MEAL_SLOT_LABELS,
  type DietLogEntry,
  type Food,
  type MacroPer100g,
  type MealSlot,
} from "@/domain";
import { MacroRow } from "@/features/nutrition";
import { EmptyState, SectionTitle, formatDate, todayIso } from "./Parts";
import { QueuedChip, useQueuedMap } from "./QueuedNotice";
import { FoodPicker } from "./FoodPicker";
import { UndoBanner } from "./UndoBanner";
import { usePagedDietEntries } from "./useJournal";
import { useUndoWindow } from "./use-undo";

/**
 * 饮食日志（M2-2 起可写）。
 *
 * 上一版这里是只读的，横幅写着「做一半比不做更糟」。现在补齐了那四件事：
 *   1. 食物检索 → `FoodPicker` 的搜索框（只能从库里选）；
 *   2. 份量记忆 → 50/100/150/200g 预设 + 最近用过的食物；
 *   3. 一餐多条目 → 每条独立一行，删一条不影响别的；
 *   4. 当日汇总 → 每条日期下方现算合计。
 *
 * 仍然不做的事：按目标算「今天还差多少」。目标值取决于体重、活动量、训练日，
 * 那属于 M4 的复盘功能，这一版凑上去只会给出一个看起来很专业的错误数字。
 */
export function DietLogPanel() {
  const { items, loading, loadingMore, hasMore, reload, loadMore } = usePagedDietEntries();
  const [foods, setFoods] = useState<ReadonlyMap<string, Food> | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<{ entry: DietLogEntry; label: string } | null>(
    null,
  );
  const undo = useUndoWindow();
  const [undoError, setUndoError] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  // 断网时记的那一条只在本机——行里标「待上传」，别让人以为云端已经有了
  const queued = useQueuedMap();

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

  async function handleDelete(entry: DietLogEntry, label: string) {
    if (confirmId !== entry.id) {
      setConfirmId(entry.id);
      setError(null);
      return;
    }
    setBusyId(entry.id);
    setError(null);
    try {
      const ok = await deleteDietEntry(entry.id);
      if (!ok) {
        setError("没删掉：浏览器没让写本地存储（无痕模式或配额满了）");
        return;
      }
      setConfirmId(null);
      setSnapshot({ entry, label });
      undo.start(label);
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  async function handleUndo() {
    if (!snapshot) return;
    const outcome = await restoreDietEntry(snapshot.entry);
    if (outcome === "restored") {
      setSnapshot(null);
      setUndoError(null);
      undo.clear();
      await reload();
      return;
    }
    setUndoError(
      outcome === "conflict"
        ? "这条已经被别的标签页写过，没有覆盖它"
        : "恢复失败：浏览器不让你写本地存储",
    );
  }

  /**
   * 照昨天记（M9-3）：把昨天同一餐次、同一种食物、同样克数的条目复制到今天。
   * 去重键用「餐次|食物|克数」——同一种食物今天吃两次不同份量是合理的，
   * 所以不去按食物去重。
   */
  async function handleCopyYesterday() {
    setCopying(true);
    setCopyNote(null);
    try {
      const today = todayIso();
      const yesterday = new Date(`${today}T00:00:00`);
      yesterday.setDate(yesterday.getDate() - 1);
      const yIso = [
        yesterday.getFullYear(),
        String(yesterday.getMonth() + 1).padStart(2, "0"),
        String(yesterday.getDate()).padStart(2, "0"),
      ].join("-");

      const page = await listDietEntriesPage({ limit: 200, since: yIso });
      const source = page.filter((entry) => entry.date === yIso);
      if (source.length === 0) {
        setCopyNote(`昨天（${yIso}）没有饮食记录可以照抄。`);
        return;
      }

      const taken = new Set(
        items.filter((entry) => entry.date === today).map((entry) => `${entry.slot}|${entry.foodId}|${entry.grams}`),
      );
      let copied = 0;
      let skipped = 0;
      for (const entry of source) {
        const key = `${entry.slot}|${entry.foodId}|${entry.grams}`;
        if (taken.has(key)) {
          skipped += 1;
          continue;
        }
        await createDietEntry({ date: today, slot: entry.slot, foodId: entry.foodId, grams: entry.grams });
        taken.add(key);
        copied += 1;
      }
      setCopyNote(
        copied > 0
          ? `已照昨天记下 ${copied} 条${skipped > 0 ? `，跳过 ${skipped} 条今天已有的` : ""}。`
          : `昨天那 ${skipped} 条今天都已经记过了。`,
      );
      await reload();
    } catch (err) {
      setCopyNote(err instanceof Error ? err.message : "复制失败，稍后再试");
    } finally {
      setCopying(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-surface/30 px-4 py-3">
        <p className="text-[12px] text-ink">
          今天和昨天吃得一样？
          <span className="ml-2 text-[11px] text-muted">按餐次、食物、克数原样复制到今天。</span>
        </p>
        <button
          type="button"
          onClick={() => void handleCopyYesterday()}
          disabled={copying}
          data-copy-yesterday
          className="border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-50"
        >
          {copying ? "复制中…" : "照昨天记"}
        </button>
      </div>
      {copyNote && (
        <p role="status" className="text-[11px] text-muted">
          {copyNote}
        </p>
      )}

      <FoodPicker onSaved={() => void reload()} />

      {snapshot && undo.pending && (
        <UndoBanner
          label={`${snapshot.entry.grams} g ${snapshot.label}`}
          secondsLeft={undo.secondsLeft}
          onUndo={handleUndo}
          onDismiss={() => {
            setSnapshot(null);
            undo.clear();
          }}
        />
      )}
      {undoError && <p className="text-[11px] text-accent">{undoError}</p>}
      {error && <p className="text-[11px] text-accent">{error}</p>}

      {loading ? (
        <p className="py-8 text-center text-[12px] text-muted">读取本地日志…</p>
      ) : days.length === 0 ? (
        <EmptyState
          title="还没有任何饮食条目"
          hint="上面选一种食物、填克数就能记下第一条。不知道吃什么可以先去营养库看看。"
          action={{ href: ROUTES.nutrition, label: "去营养库挑食物" }}
        />
      ) : (
        <>
          {days.map((day) => {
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

              <div className="flex flex-col gap-2">
                <p className="text-[10px] text-muted sm:hidden" data-table-hint>
                  这张表有 5 列，左右滑动看全。
                </p>
                <div
                  className="overflow-x-auto"
                  tabIndex={0}
                  role="group"
                  aria-label="饮食记录表，内容较宽时可横向滚动"
                >
                  <table
                    className="w-full min-w-[520px] border-collapse text-left"
                    data-diet-table
                  >
                    <caption className="sr-only">
                      {formatDate(day.date)} 的饮食记录：餐次、食物、克数、热量与蛋白，以及每行的删除
                    </caption>
                    <thead>
                      <tr className="border-b border-line">
                        {["餐次", "食物", "克数", "热量 / 蛋白", "操作"].map((h) => (
                          <th
                            key={h}
                            scope="col"
                            className="py-2 pr-3 text-[10px] font-normal tracking-[0.18em] text-muted"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {resolved.map(({ entry, food, macros }) => (
                        <tr
                          key={entry.id}
                          data-diet-row={entry.id}
                          className="border-b border-line/50 align-baseline"
                        >
                          <td className="py-2 pr-3 whitespace-nowrap">
                            <span className="border border-line px-1.5 py-0.5 text-[9px] text-muted">
                              {MEAL_SLOT_LABELS[entry.slot]}
                            </span>
                          </td>
                          {/* 行首用 th scope="row"：读屏念「鸡胸肉（生）· 午餐 · 150 克」，而不是一串孤立数字 */}
                          <th scope="row" className="py-2 pr-3 text-left font-normal">
                            <span className="flex flex-wrap items-baseline gap-2">
                              <span className="text-[13px] text-ink">
                                {food ? food.nameZh : "（未知食物）"}
                              </span>
                              {queued.get(entry.id) && (
                                <QueuedChip status={queued.get(entry.id)!} />
                              )}
                            </span>
                            {food?.data.verified && (
                              <span className="mt-0.5 block text-[9px] text-muted">
                                营养值来源：{food.data.sourceRef?.label ?? "USDA FoodData Central"}
                              </span>
                            )}
                          </th>
                          <td className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap text-muted">
                            {entry.grams} g
                          </td>
                          <td className="py-2 pr-3 font-mono text-[11px] whitespace-nowrap text-muted">
                            {macros ? `${macros.kcal} kcal · 蛋白 ${macros.proteinG} g` : "—"}
                          </td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                void handleDelete(entry, food ? food.nameZh : "这条记录")
                              }
                              disabled={busyId === entry.id}
                              aria-label={`删除 ${food ? food.nameZh : "这条记录"}`}
                              className={`text-[10px] transition-colors disabled:opacity-50 ${
                                confirmId === entry.id
                                  ? "text-accent underline"
                                  : "text-muted hover:text-accent"
                              }`}
                            >
                              {busyId === entry.id
                                ? "删除中…"
                                : confirmId === entry.id
                                  ? "确认删除"
                                  : "删除"}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div
                data-day-total={day.date}
                data-total-kcal={dayTotal.kcal}
                className="flex flex-wrap items-baseline gap-3 border border-line bg-surface/30 px-4 py-2.5"
              >
                <span className="text-[11px] font-bold text-ink">当日合计</span>
                <MacroRow macros={dayTotal} unit={null} dense />
              </div>
            </section>
          );
          })}

          {hasMore && (
            <div className="flex justify-center">
              <button
                type="button"
                data-load-more
                disabled={loadingMore}
                onClick={() => void loadMore()}
                className="tap border border-line px-4 py-2 text-[11px] text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
              >
                {loadingMore ? "加载中…" : "加载更多饮食记录"}
              </button>
            </div>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Link href={ROUTES.nutrition} className="text-[11px] text-accent hover:underline">
          去食物库查营养数据 →
        </Link>
        <span className="text-[10px] text-muted">
          营养数值来自 USDA FoodData Central；删掉一条有 10 秒后悔窗口。示例摄入量不代表任何建议，非医疗建议。
        </span>
      </div>
    </div>
  );
}
