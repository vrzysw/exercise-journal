"use client";

import { useEffect, useMemo, useState } from "react";

import type { Food, MealSlot } from "@/domain";
import { MEAL_SLOT_LABELS } from "@/domain";
import {
  createDietEntry,
  getFoodIndex,
  listDietEntries,
  scaleMacros,
} from "@/data/repositories";

import { Field, inputClass, todayIso } from "./Parts";

/**
 * 记一条饮食。
 *
 * 三个刻意的设计：
 *   1. **只能从库里选**，不让人手打食物名 —— 手打的"鸡胸"和库里的
 *      "鸡胸肉（去皮）"是两条不同的东西，很快就没有一条能算对。
 *   2. **份量用预设 + 可改**：50/100/150/200g 覆盖大多数情况，
 *      但真按秤吃的人一定要能填 137g —— 预设只是省事，不是规则。
 *   3. **最近用过的排前面**：一个人一个星期吃的食物种类通常不超过二十种，
 *      每次都从 200 条里搜是纯粹的浪费。
 */

const GRAM_PRESETS = [50, 100, 150, 200] as const;

const SLOT_ORDER: readonly MealSlot[] = [
  "breakfast",
  "lunch",
  "dinner",
  "snack",
  "pre-workout",
  "post-workout",
];

/** 当前时间大致落在哪一餐：只用来给一个默认值，用户随时能改 */
function defaultSlot(): MealSlot {
  const hour = new Date().getHours();
  if (hour < 10) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 21) return "dinner";
  return "snack";
}

export function FoodPicker({ onSaved }: { onSaved?: () => void }) {
  const [foods, setFoods] = useState<ReadonlyMap<string, Food> | null>(null);
  const [recentIds, setRecentIds] = useState<readonly string[]>([]);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [slot, setSlot] = useState<MealSlot>(defaultSlot);
  const [date, setDate] = useState(todayIso);
  const [grams, setGrams] = useState("100");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  /**
   * 水合标记（与 `/journal/data` 的 `data-hydrated` 同一条经验）：
   * SSR 出来的日期输入框在 React 挂载前就已经能被填，「填完被初始化覆盖成今天」
   * 是真实会发生的竞态——人和 e2e 都会撞上。挂载后把标记挂到表单上，
   * e2e 等这个标记再动手；也顺便说明这块 UI 什么时候才真的可交互。
   */
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [index, entries] = await Promise.all([getFoodIndex(), listDietEntries()]);
      if (!alive) return;
      setFoods(index);
      // 按最后写入时间倒序去重，取前 6 个「最近吃过」
      const seen: string[] = [];
      for (const entry of entries) {
        if (!seen.includes(entry.foodId)) seen.push(entry.foodId);
        if (seen.length >= 6) break;
      }
      setRecentIds(seen.filter((id) => index.has(id)));
    })();
    return () => {
      alive = false;
    };
  }, []);

  const selected = selectedId && foods ? (foods.get(selectedId) ?? null) : null;
  const gramsNumber = Number(grams);
  const preview =
    selected && Number.isFinite(gramsNumber) && gramsNumber > 0
      ? scaleMacros(selected.macrosPer100g, gramsNumber)
      : null;

  const results = useMemo(() => {
    if (!foods) return [];
    const keyword = query.trim().toLowerCase();
    if (!keyword) {
      return recentIds.map((id) => foods.get(id)).filter((f): f is Food => Boolean(f));
    }
    const hit: Food[] = [];
    for (const food of foods.values()) {
      const nameEn = (food.nameEn ?? "").toLowerCase();
      if (food.nameZh.toLowerCase().includes(keyword) || nameEn.includes(keyword)) {
        hit.push(food);
        if (hit.length >= 8) break;
      }
    }
    return hit;
  }, [foods, query, recentIds]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavedNote(null);
    if (!selected) {
      setError("先在上面选一种食物");
      return;
    }
    if (!Number.isFinite(gramsNumber) || gramsNumber <= 0) {
      setError("克数要填一个正数");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const entry = await createDietEntry({
        date,
        slot,
        foodId: selected.id,
        grams: gramsNumber,
      });
      setSavedNote(
        `已记 ${entry.grams} g ${selected.nameZh}（${MEAL_SLOT_LABELS[entry.slot]}）`,
      );
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "没存进去，再试一次");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-hydrated={hydrated ? "true" : undefined}
      className="border border-line bg-surface/40 px-4 py-4 sm:px-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-mono text-[11px] tracking-[0.18em] text-accent">
          记一条 · ADD FOOD
        </h2>
        <p className="text-[11px] text-muted">
          宏量营养素按每 100g 现算，不让你手填 —— 手填的数字和库里的迟早对不上。
        </p>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <Field label="食物 Food">
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSavedNote(null);
            }}
            placeholder="搜中文名或英文名，如 鸡胸 / chicken"
            className={inputClass}
            aria-label="搜索食物"
          />
        </Field>
        <Field label="餐次 Slot">
          <select
            value={slot}
            onChange={(event) => setSlot(event.target.value as MealSlot)}
            className={inputClass}
          >
            {SLOT_ORDER.map((value) => (
              <option key={value} value={value}>
                {MEAL_SLOT_LABELS[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="日期 Date">
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="mt-3" role="listbox" aria-label="食物候选">
        {!foods && <p className="text-[11px] text-muted">正在读营养库…</p>}
        {foods && results.length === 0 && (
          <p className="text-[11px] text-muted">
            没搜到。换个词试试，或者去 <a href="/nutrition" className="text-accent hover:underline">营养库</a> 看看有哪些。
          </p>
        )}
        <div className="flex flex-wrap gap-1.5">
          {results.map((food) => {
            const active = food.id === selectedId;
            return (
              <button
                key={food.id}
                type="button"
                onClick={() => {
                  setSelectedId(food.id);
                  setSavedNote(null);
                  setError(null);
                }}
                aria-pressed={active}
                className={`border px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                  active
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-line text-ink hover:border-accent/60 hover:text-accent"
                }`}
              >
                {food.nameZh}
                <span className="ml-1.5 font-mono text-[10px] text-muted">
                  {food.macrosPer100g.kcal} kcal/100g
                </span>
              </button>
            );
          })}
        </div>
        {!query.trim() && recentIds.length > 0 && (
          <p className="mt-1.5 text-[10px] text-muted">上面是最近吃过的</p>
        )}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[auto_1fr]">
        <Field label="克数 Grams">
          <div className="flex items-center gap-1.5">
            <input
              inputMode="decimal"
              value={grams}
              onChange={(event) => {
                setGrams(event.target.value);
                setSavedNote(null);
              }}
              className={`${inputClass} w-24`}
              aria-label="克数"
            />
            <span className="font-mono text-[11px] text-muted">g</span>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {GRAM_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setGrams(String(preset))}
                aria-pressed={gramsNumber === preset}
                className={`border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                  gramsNumber === preset
                    ? "border-accent/60 text-accent"
                    : "border-line text-muted hover:border-accent/40 hover:text-accent"
                }`}
              >
                {preset}g
              </button>
            ))}
          </div>
        </Field>

        <Field label="这一条大概吃进去">
          <div className="flex min-h-[38px] flex-wrap items-baseline gap-x-4 gap-y-1 border border-line/60 bg-surface/60 px-3 py-2 font-mono text-[12px]">
            {preview ? (
              <>
                <span className="text-ink">{preview.kcal} kcal</span>
                <span className="text-muted">蛋白 {preview.proteinG} g</span>
                <span className="text-muted">碳水 {preview.carbG} g</span>
                <span className="text-muted">脂肪 {preview.fatG} g</span>
              </>
            ) : (
              <span className="text-muted">选好食物和克数，这里会算出来</span>
            )}
          </div>
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="border border-accent bg-accent px-4 py-2 text-[12px] font-bold text-[rgb(var(--accent-ink))] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "保存中…" : "记下这一条"}
        </button>
        {error && <span className="text-[11px] text-accent">{error}</span>}
        {!error && savedNote && <span className="text-[11px] text-muted">{savedNote}</span>}
      </div>
    </form>
  );
}
