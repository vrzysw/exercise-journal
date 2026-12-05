"use client";

import { useEffect, useMemo, useState } from "react";
import type { KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";

import { cn } from "@/lib/cn";

import type { AtlasMuscleVM } from "@/components/atlas/atlas-views.data";
import { GROUP_LABELS } from "@/components/atlas/muscle-map.data";
import { MUSCLE_GROUPS } from "@/domain";
import type { MuscleGroupId } from "@/domain";

const MAX_RESULTS = 8;

/**
 * 锻炼部位的别名表：用户可能说「胸」「胸肌」「core」「大腿」「腿」，
 * 这些都不是肌肉名，但都该把整组点亮。
 */
const GROUP_ALIASES: Record<MuscleGroupId, readonly string[]> = {
  chest: ["胸", "胸肌", "胸部", "chest", "pec", "pecs", "pectoral"],
  back: ["背", "背部", "背肌", "back", "lat", "lats"],
  shoulder: ["肩", "肩部", "肩肌", "shoulder", "delt", "delts"],
  arm: ["臂", "手臂", "胳膊", "臂部", "arm", "arms", "biceps", "triceps"],
  abdomen: ["腹", "腹部", "腹肌", "核心", "abs", "core", "abdominal"],
  glute: ["臀", "臀部", "臀肌", "屁股", "glute", "glutes", "butt"],
  thigh: ["腿", "大腿", "股四头", "腿前侧", "thigh", "quad", "quads"],
  calf: ["小腿", "腓肠", "腿后侧", "calf", "calves"],
};

/** 部位查询命中结果，按别名匹配强弱排序。 */
export function matchGroupQueries(rawQuery: string): MuscleGroupId[] {
  const query = normalizeMuscleQuery(rawQuery);
  if (!query) return [];
  const scored: { id: MuscleGroupId; score: number }[] = [];
  for (const group of MUSCLE_GROUPS) {
    const aliases = [group.label, group.labelEn, ...GROUP_ALIASES[group.id]];
    let best = 0;
    for (const alias of aliases) {
      const normalized = normalizeMuscleQuery(alias);
      if (!normalized) continue;
      if (normalized === query) best = Math.max(best, 100);
      else if (normalized.startsWith(query)) best = Math.max(best, 80);
      // 单字别名（「背」「胸」「腿」）只在整词相等时算命中；
      // 否则「背阔」会被「背」抢走，整组高亮盖掉用户真正想选的那块肌肉。
      else if (normalized.length >= 2 && query.includes(normalized)) best = Math.max(best, 70);
      else if (normalized.includes(query) && query.length >= 2) best = Math.max(best, 50);
    }
    if (best > 0) scored.push({ id: group.id, score: best });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.id);
}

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
        scoreField(GROUP_LABELS[muscle.group], query, 45),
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
  /** 当前按部位整组高亮时传进来，用于把对应 chip 标亮。 */
  selectedGroup?: MuscleGroupId | null;
}

/**
 * 搜索框 + 结果列表（M9-7）。
 *
 * 选中只改 URL（router.replace，不整页刷新）：服务端页面照常渲染静态骨架，
 * 客户端按 ?focus 从同一份 props 里取肌肉并更新信息卡/视图器。
 */
export function MuscleSearch({
  muscles,
  selectedSlug,
  selectedGroup = null,
}: MuscleSearchProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  const results = useMemo(() => searchMuscles(muscles, query), [muscles, query]);
  const groupMatches = useMemo(() => matchGroupQueries(query), [query]);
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

  const chooseGroup = (group: MuscleGroupId | null) => {
    router.replace(group ? `${pathname}?group=${group}` : pathname, {
      scroll: false,
    });
  };

  const groupCount = (group: MuscleGroupId) =>
    muscles.filter((muscle) => muscle.group === group).length;

  const safeActiveIndex =
    results.length === 0 ? 0 : Math.min(activeIndex, results.length - 1);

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
      // 只输了一个部位（如「背」）而没挑具体肌肉时，Enter 直接整组高亮。
      // 判据是「没有哪块肌肉的名字正好等于输入」：这样「背」= 整组，
      // 「背阔肌」= 单块，不会因为模糊匹配把部位查杀成第一块肌肉。
      const normalizedQuery = normalizeMuscleQuery(query);
      const exactMuscle = results.find(
        (muscle) =>
          normalizeMuscleQuery(muscle.nameZh) === normalizedQuery ||
          normalizeMuscleQuery(muscle.nameEn) === normalizedQuery ||
          normalizeMuscleQuery(muscle.latinName ?? "") === normalizedQuery,
      );
      const groupOnly = groupMatches.length > 0 && !exactMuscle;
      if (groupOnly) {
        event.preventDefault();
        chooseGroup(groupMatches[0]);
        return;
      }
      const target = results[safeActiveIndex];
      if (target) {
        event.preventDefault();
        choose(target);
        return;
      }
      if (groupMatches.length > 0) {
        event.preventDefault();
        chooseGroup(groupMatches[0]);
      }
      return;
    }
    if (event.key === "Escape") {
      setQuery("");
    }
  };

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
          placeholder="肌肉名，或部位：背 / 胸 / 腿 / 核心…"
          aria-label="搜索肌肉或锻炼部位"
          autoComplete="off"
          spellCheck={false}
          className="w-full border border-line bg-bg px-3 py-2 text-[14px] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </label>

      <div className="flex flex-wrap items-center gap-1.5" data-muscle-group-chips>
        {MUSCLE_GROUPS.map((group) => {
          const active = selectedGroup === group.id;
          return (
            <button
              key={group.id}
              type="button"
              data-muscle-group={group.id}
              data-active={active ? "true" : "false"}
              aria-pressed={active}
              onClick={() => chooseGroup(active ? null : group.id)}
              className={cn(
                "tap border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors",
                active
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line text-muted hover:border-accent hover:text-accent",
              )}
            >
              {group.label}
              <span className="ml-1 opacity-60">{groupCount(group.id)}</span>
            </button>
          );
        })}
        <button
          type="button"
          data-muscle-group-clear
          onClick={() => chooseGroup(null)}
          className="tap ml-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted underline decoration-line underline-offset-4 hover:text-accent"
        >
          全部
        </button>
      </div>

      <p className="text-[11px] leading-relaxed text-muted" aria-live="polite">
        {query
          ? results.length > 0 || groupMatches.length > 0
            ? `${results.length} 块肌肉${groupMatches.length > 0 ? " · 部位可整组高亮" : ""} · ↑↓ 选择，Enter 定位`
            : "没有匹配；试试中文名、英文名，或直接输入「背」「胸」「腿」。"
          : `共 ${muscles.length} 块肌肉；点上面的部位能一次点亮整组。`}
      </p>

      {query && groupMatches.length > 0 ? (
        <ul className="flex flex-col gap-1" aria-label="部位结果">
          {groupMatches.slice(0, 3).map((groupId) => {
            const group = MUSCLE_GROUPS.find((item) => item.id === groupId);
            if (!group) return null;
            return (
              <li key={groupId}>
                <button
                  type="button"
                  data-muscle-group-option={groupId}
                  onClick={() => chooseGroup(groupId)}
                  className="tap flex w-full items-baseline justify-between gap-3 border border-line/70 bg-surface/60 px-2 py-2 text-left hover:border-accent"
                >
                  <span className="text-[13px] text-ink">
                    部位 · {group.label}
                    <span className="ml-2 text-[11px] text-muted">
                      {groupCount(groupId)} 块一起高亮
                    </span>
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-accent">
                    highlight →
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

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
