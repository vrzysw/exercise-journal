"use client";

import { useEffect, useMemo, useState } from "react";
import type { KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";

import { cn } from "@/lib/cn";

import type { AtlasMuscleVM } from "@/components/atlas/atlas-views.data";
import { GROUP_LABELS } from "@/components/atlas/muscle-map.data";

const MAX_RESULTS = 8;

/**
 * 归一化：大小写、全半角、空格与常见分隔符都不参与匹配。
 * 例：「背阔肌」「背阔」「背 阔」都会落到 `背阔`。
 */
export function normalizeMuscleQuery(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\s\-_·・/\\()（）]+/g, "");
}

function scoreField(
  haystack: string | null | undefined,
  query: string,
  base: number,
): number {
  if (!haystack) return 0;
  const normalized = normalizeMuscleQuery(haystack);
  if (!normalized) return 0;
  if (normalized === query) return base + 40;
  if (normalized.startsWith(query)) return base + 30;
  const index = normalized.indexOf(query);
  if (index >= 0) return base + 20 - Math.min(index, 10);
  // 松散子序列：允许「背斜肌」这类跳字输入，但分数低，排在精确命中后面。
  let cursor = 0;
  for (let i = 0; i < normalized.length && cursor < query.length; i += 1) {
    if (normalized[i] === query[cursor]) cursor += 1;
  }
  return cursor === query.length ? base - 20 : 0;
}

/**
 * 归一化模糊搜索：姓名（中/英/拉丁）优先，功能描述兜底。
 * 不引 fuse.js——60 块肌肉的规模，简单打分足够，也更好解释。
 */
export function searchMuscles(
  muscles: readonly AtlasMuscleVM[],
  rawQuery: string,
): AtlasMuscleVM[] {
  const query = normalizeMuscleQuery(rawQuery);
  if (!query) return [];
  return muscles
    .map((muscle) => ({
      muscle,
      score: Math.max(
        scoreField(muscle.nameZh, query, 100),
        scoreField(muscle.nameEn, query, 80),
        scoreField(muscle.latinName, query, 70),
        scoreField(muscle.primaryFunction, query, 30),
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.muscle.nameZh.localeCompare(b.muscle.nameZh, "zh"),
    )
    .slice(0, MAX_RESULTS)
    .map((entry) => entry.muscle);
}

export interface MuscleSearchProps {
  muscles: readonly AtlasMuscleVM[];
  selectedSlug: string | null;
}

/**
 * 搜索框 + 结果列表（M9-7）。
 *
 * 选中只改 URL（router.replace，不整页刷新）：服务端页面照常渲染静态骨架，
 * 客户端按 ?focus 从同一份 props 里取肌肉并更新信息卡/视图器。
 */
export function MuscleSearch({ muscles, selectedSlug }: MuscleSearchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  const results = useMemo(() => searchMuscles(muscles, query), [muscles, query]);
  const selected = muscles.find((muscle) => muscle.slug === selectedSlug) ?? null;

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const choose = (muscle: AtlasMuscleVM) => {
    router.replace(`${pathname}?focus=${encodeURIComponent(muscle.slug)}`, {
      scroll: false,
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      if (!results.length) return;
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % results.length);
      return;
    }
    if (event.key === "ArrowUp") {
      if (!results.length) return;
      event.preventDefault();
      setActiveIndex((current) => (current - 1 + results.length) % results.length);
      return;
    }
    if (event.key === "Enter") {
      const target = results[activeIndex];
      if (!target) return;
      event.preventDefault();
      choose(target);
      return;
    }
    if (event.key === "Escape") {
      setQuery("");
    }
  };

  const safeActiveIndex =
    results.length === 0 ? 0 : Math.min(activeIndex, results.length - 1);

  return (
    <div
      className="flex flex-col gap-3"
      data-muscle-search
      data-hydrated={hydrated ? "true" : undefined}
    >
      <label className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
          Search · 搜肌肉
        </span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="中文 / 英文 / 拉丁名 / 功能，如 背阔"
          aria-label="搜索肌肉"
          autoComplete="off"
          spellCheck={false}
          className="w-full border border-line bg-bg px-3 py-2 text-[14px] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </label>

      <p className="text-[11px] leading-relaxed text-muted" aria-live="polite">
        {query
          ? results.length > 0
            ? `匹配 ${results.length} 块 · ↑↓ 选择，Enter 定位`
            : "没有匹配的肌肉；试试中文名、英文名或功能关键词。"
          : `共 ${muscles.length} 块肌肉，输入即实时收窄。`}
      </p>

      {results.length > 0 ? (
        <ul
          role="listbox"
          aria-label="搜索结果"
          className="flex flex-col divide-y divide-line/70 border-y border-line/70"
        >
          {results.map((muscle, index) => {
            const isActive = index === safeActiveIndex;
            const isSelected = muscle.slug === selectedSlug;
            return (
              <li
                key={muscle.slug}
                role="option"
                aria-selected={isSelected}
                tabIndex={-1}
                data-muscle-option={muscle.slug}
                data-active={isActive ? "true" : "false"}
                onClick={() => choose(muscle)}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn(
                  "flex cursor-pointer items-baseline justify-between gap-3 px-2 py-2 text-left transition-colors",
                  isActive ? "bg-surface" : "bg-transparent",
                )}
              >
                <span className="min-w-0">
                  <span className="text-[14px] text-ink">{muscle.nameZh}</span>
                  <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                    {muscle.nameEn}
                  </span>
                  {muscle.latinName ? (
                    <span className="ml-2 text-[11px] italic text-muted">
                      {muscle.latinName}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                  {GROUP_LABELS[muscle.group]}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {selected ? (
        <p className="text-[12px] text-muted" data-muscle-current={selected.slug}>
          当前：<span className="text-ink">{selected.nameZh}</span>
        </p>
      ) : null}
    </div>
  );
}
