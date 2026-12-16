import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { FilterRow } from "@/components/ui/FilterRow";
import { DataStatus } from "@/components/ui/DataStatus";
import { SearchField, withoutQuery } from "@/components/ui/SearchField";
import {
  GROUP_ORDER,
  MUSCLE_GROUP_ALIASES,
  MUSCLE_REGION_ALIASES,
  REGION_ORDER,
  matchesCoarse,
} from "@/lib/library-search";
import { MuscleGroupSection } from "@/features/muscles";
import {
  LAYER_LABELS,
  MUSCLE_GROUPS,
  REGION_LABELS,
  type Muscle,
  type MuscleGroupId,
  type MuscleLayer,
  type Region,
} from "@/domain";
import { listMuscles } from "@/data/repositories";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

const MUSCLES_DESCRIPTION =
  "按身体部位、肌群与层次查阅肌肉解剖信息：起止点、神经支配、关节功能。";

export const metadata: Metadata = {
  title: "人体肌肉",
  description: MUSCLES_DESCRIPTION,
  ...shareMetadata({ title: "人体肌肉 · EXERCISE", description: MUSCLES_DESCRIPTION, card: "muscles" }),
};

type SearchParams = { region?: string; group?: string; layer?: string; q?: string };

const isRegion = (v: string | undefined): v is Region =>
  !!v && v in REGION_LABELS;
const isGroup = (v: string | undefined): v is MuscleGroupId =>
  !!v && MUSCLE_GROUPS.some((g) => g.id === v);
const isLayer = (v: string | undefined): v is MuscleLayer => !!v && v in LAYER_LABELS;

/** 按肌群分组，组的顺序跟随 MUSCLE_GROUPS（解剖顺序），不跟随字母序 */
function groupByMuscleGroup(muscles: readonly Muscle[]) {
  const buckets = new Map<MuscleGroupId, Muscle[]>();
  for (const g of MUSCLE_GROUPS) buckets.set(g.id, []);
  for (const m of muscles) buckets.get(m.group)?.push(m);
  return MUSCLE_GROUPS.map((g) => ({
    meta: g,
    items: buckets.get(g.id) ?? [],
  })).filter((b) => b.items.length > 0);
}

export default async function MusclesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;

  // URL 里的值一律当作不可信输入：非法值直接忽略（而不是 404），
  // 因为用户手改 URL 时更可能是笔误，不该看到报错页。
  const region = isRegion(sp.region) ? sp.region : undefined;
  const group = isGroup(sp.group) ? sp.group : undefined;
  const layer = isLayer(sp.layer) ? sp.layer : undefined;
  const q = (sp.q ?? "").trim();

  const all = await listMuscles();
  const filtered = all.filter(
    (m) =>
      (!region || m.region === region) &&
      (!group || m.group === group) &&
      (!layer || m.layer === layer) &&
      matchesCoarse(
        q,
        [m.nameZh, m.nameEn, m.latinName, m.slug],
        [...MUSCLE_GROUP_ALIASES[m.group], ...MUSCLE_REGION_ALIASES[m.region]],
      ),
  );

  const ordered = [...filtered].sort(
    (a, b) =>
      REGION_ORDER[a.region] - REGION_ORDER[b.region] ||
      GROUP_ORDER[a.group] - GROUP_ORDER[b.group] ||
      (a.layer === b.layer ? 0 : a.layer === "superficial" ? -1 : 1) ||
      a.nameZh.localeCompare(b.nameZh, "zh-Hans-CN"),
  );
  const sections = groupByMuscleGroup(ordered);
  const hasFilter = Boolean(region || group || layer || q);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        index="01"
        kicker="Anatomy"
        title="人体肌肉"
        titleEn="Muscle Atlas"
        description="按名称或部位搜索，也可按肌群、层次筛选。"
      />

      <SearchField
        action={ROUTES.muscles}
        query={q}
        placeholder="搜肌肉名或部位：背阔肌 / 背部 / 核心 / latissimus…"
        clearHref={withoutQuery(ROUTES.muscles, { region, group, layer, q })}
        hidden={{ region, group, layer }}
      />

      <DataStatus
        items={[
          { label: "块肌肉", value: all.length },
          { label: "条解剖已校对", value: all.filter((m) => m.anatomy.verified).length },
          { label: "个肌群", value: MUSCLE_GROUPS.length },
          { label: "个部位", value: Object.keys(REGION_LABELS).length },
        ]}
      />

      <section aria-label="筛选" className="divide-y divide-line border-y border-line">
        <FilterRow
          label="REGION 部位"
          param="region"
          basePath={ROUTES.muscles}
          current={region ?? null}
          query={{ group, layer }}
          options={Object.entries(REGION_LABELS).map(([value, label]) => ({ value, label }))}
        />
        <FilterRow
          label="GROUP 肌群"
          param="group"
          basePath={ROUTES.muscles}
          current={group ?? null}
          query={{ region, layer }}
          options={MUSCLE_GROUPS.map((g) => ({ value: g.id, label: g.label }))}
        />
        <FilterRow
          label="LAYER 层次"
          param="layer"
          basePath={ROUTES.muscles}
          current={layer ?? null}
          query={{ region, group }}
          options={Object.entries(LAYER_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />
      </section>

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-[13px] text-muted">
          共 <span className="font-mono text-ink">{filtered.length}</span> 块
          {hasFilter && <span className="text-muted"> · 已筛选</span>}
          {q && <span className="text-muted"> · 关键词「{q}」</span>}
        </p>
        {hasFilter && (
          <Link
            href={ROUTES.muscles}
            className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted underline decoration-line underline-offset-4 hover:text-accent"
          >
            清除筛选 ×
          </Link>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-start gap-2 border border-dashed border-line p-6">
          <p className="text-[15px] text-ink">没有匹配的肌肉。</p>
          <p className="text-[13px] text-muted">
            换个关键词，或
            <Link href={ROUTES.muscles} className="ml-1 text-accent underline underline-offset-4">
              清除筛选
            </Link>
            。
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-9">
          {sections.map(({ meta, items }) => (
            <MuscleGroupSection
              key={meta.id}
              label={meta.label}
              labelEn={meta.labelEn}
              muscles={items}
            />
          ))}
        </div>
      )}
    </div>
  );
}
