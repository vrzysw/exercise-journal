import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { FilterRow } from "@/components/ui/FilterRow";
import { DataStatus } from "@/components/ui/DataStatus";
import { SearchField, withoutQuery } from "@/components/ui/SearchField";
import { MUSCLE_GROUP_ALIASES, matchesCoarse } from "@/lib/library-search";
import { EquipmentSection } from "@/features/equipment";
import {
  DIFFICULTY_LABELS,
  EQUIPMENT_FORM_LABELS,
  MUSCLE_GROUPS,
  RESISTANCE_TYPE_LABELS,
  type Difficulty,
  type Muscle,
  type MuscleGroupId,
  type ResistanceType,
} from "@/domain";
import { listEquipment, listMuscles } from "@/data/repositories";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

const EQUIPMENT_DESCRIPTION =
  "按阻力类型与目标肌群双向检索器械：调节步骤、安全注意与替代方案。";

export const metadata: Metadata = {
  title: "健身器械",
  description: EQUIPMENT_DESCRIPTION,
  ...shareMetadata({ title: "健身器械 · EXERCISE", description: EQUIPMENT_DESCRIPTION, card: "equipment" }),
};

type SearchParams = { resistance?: string; target?: string; level?: string; q?: string };

const isResistance = (v: string | undefined): v is ResistanceType =>
  !!v && v in RESISTANCE_TYPE_LABELS;
const isGroup = (v: string | undefined): v is MuscleGroupId =>
  !!v && MUSCLE_GROUPS.some((g) => g.id === v);
const isDifficulty = (v: string | undefined): v is Difficulty =>
  !!v && v in DIFFICULTY_LABELS;

/** 阻力类型的展示顺序：从最常用的自由重量开始，支撑器材放最后 */
const RESISTANCE_ORDER: ResistanceType[] = [
  "free-weight",
  "machine",
  "bodyweight",
  "band",
  "cardio",
  "support",
];

export default async function EquipmentPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;

  const resistance = isResistance(sp.resistance) ? sp.resistance : undefined;
  const target = sp.target === "none" || isGroup(sp.target) ? sp.target : undefined;
  const level = isDifficulty(sp.level) ? sp.level : undefined;
  const q = (sp.q ?? "").trim();

  const [all, muscles] = await Promise.all([listEquipment(), listMuscles()]);

  const muscleById = new Map(muscles.map((m) => [m.id, m as Muscle]));
  const resolve = (ids: readonly string[]): readonly Muscle[] =>
    ids.map((id) => muscleById.get(id)).filter((m): m is Muscle => Boolean(m));

  const filtered = all.filter((e) => {
    const targetGroups = resolve(e.targetMuscleIds).map((m) => m.group);
    const coarse = matchesCoarse(
      q,
      [
        e.nameZh,
        e.nameEn,
        e.slug,
        EQUIPMENT_FORM_LABELS[e.form],
        RESISTANCE_TYPE_LABELS[e.resistanceType],
        DIFFICULTY_LABELS[e.difficulty],
        ...(e.targetMuscleIds.length === 0 ? ["通用载荷"] : []),
      ],
      targetGroups.flatMap((g) => MUSCLE_GROUP_ALIASES[g]),
    );
    if (!coarse) return false;
    if (resistance && e.resistanceType !== resistance) return false;
    if (level && e.difficulty !== level) return false;
    if (target === "none" && e.targetMuscleIds.length > 0) return false;
    if (target && target !== "none") {
      const groups = resolve(e.targetMuscleIds).map((m) => m.group);
      if (!groups.includes(target)) return false;
    }
    return true;
  });

  const genericCount = all.filter((e) => e.targetMuscleIds.length === 0).length;
  const hasFilter = Boolean(resistance || target || level || q);

  const sections = RESISTANCE_ORDER.map((type) => ({
    type,
    items: filtered
      .filter((e) => e.resistanceType === type)
      .map((e) => ({ equipment: e, targetMuscles: resolve(e.targetMuscleIds) })),
  })).filter((s) => s.items.length > 0);

  const emptyHint = q
    ? "没有匹配的器械。换个关键词，或清除搜索。"
    : "这个组合下没有器械。去掉一个条件再试。";

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        index="02"
        kicker="Equipment"
        title="健身器械"
        titleEn="Equipment Library"
        description="按名称或部位搜索，也可按阻力、难度筛选。"
      />

      <SearchField
        action={ROUTES.equipment}
        query={q}
        placeholder="搜器械名：深蹲架 / barbell / 龙门架…"
        clearHref={withoutQuery(ROUTES.equipment, { resistance, target, level, q })}
        hidden={{ resistance, target, level }}
      />

      <DataStatus
        items={[
          { label: "台器械", value: all.length },
          { label: "种阻力类型", value: Object.keys(RESISTANCE_TYPE_LABELS).length },
          { label: "种形态", value: Object.keys(EQUIPMENT_FORM_LABELS).length },
          { label: "台通用载荷", value: genericCount },
        ]}
      />

      <section aria-label="筛选" className="divide-y divide-line border-y border-line">
        <FilterRow
          label="RESISTANCE 阻力"
          param="resistance"
          basePath={ROUTES.equipment}
          current={resistance ?? null}
          query={{ target, level, q }}
          options={RESISTANCE_ORDER.map((v) => ({ value: v, label: RESISTANCE_TYPE_LABELS[v] }))}
        />
        <FilterRow
          label="TARGET 目标"
          param="target"
          basePath={ROUTES.equipment}
          current={target ?? null}
          query={{ resistance, level, q }}
          options={[
            ...MUSCLE_GROUPS.map((g) => ({ value: g.id, label: g.label })),
            { value: "none", label: "通用载荷" },
          ]}
        />
        <FilterRow
          label="LEVEL 难度"
          param="level"
          basePath={ROUTES.equipment}
          current={level ?? null}
          query={{ resistance, target, q }}
          options={Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />
      </section>

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-[13px] text-muted">
          共 <span className="font-mono text-ink">{filtered.length}</span> 台
          {hasFilter && <span className="text-muted"> · 已筛选</span>}
          {q && <span className="text-muted"> · 关键词「{q}」</span>}
        </p>
        {hasFilter && (
          <Link
            href={ROUTES.equipment}
            className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted underline decoration-line underline-offset-4 hover:text-accent"
          >
            清除筛选 ×
          </Link>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-start gap-2 border border-dashed border-line p-6">
          <p className="text-[15px] text-ink">{emptyHint}</p>
          <Link href={ROUTES.equipment} className="text-[13px] text-accent underline underline-offset-4">
            清除条件
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-9">
          {sections.map((s) => (
            <EquipmentSection key={s.type} type={s.type} items={s.items} />
          ))}
        </div>
      )}
    </div>
  );
}
