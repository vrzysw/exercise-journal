import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { FilterRow } from "@/components/ui/FilterRow";
import { DataStatus } from "@/components/ui/DataStatus";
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

export const metadata: Metadata = {
  title: "健身器械",
  description: "按阻力类型与目标肌群双向检索器械：调节步骤、安全注意与替代方案。",
};

type SearchParams = { resistance?: string; target?: string; level?: string };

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

  const [all, muscles] = await Promise.all([listEquipment(), listMuscles()]);

  const muscleById = new Map(muscles.map((m) => [m.id, m as Muscle]));
  const resolve = (ids: readonly string[]): readonly Muscle[] =>
    ids.map((id) => muscleById.get(id)).filter((m): m is Muscle => Boolean(m));

  const filtered = all.filter((e) => {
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
  const hasFilter = Boolean(resistance || target || level);

  const sections = RESISTANCE_ORDER.map((type) => ({
    type,
    items: filtered
      .filter((e) => e.resistanceType === type)
      .map((e) => ({ equipment: e, targetMuscles: resolve(e.targetMuscleIds) })),
  })).filter((s) => s.items.length > 0);

  /**
   * 空状态要解释「为什么空」，不能一句"没有结果"。
   * 三个轴各自都可能成为唯一原因，所以逐轴算一遍再拼文案。
   */
  const emptyHints: string[] = [];
  if (target === "none") {
    emptyHints.push(
      "「通用载荷」指杠铃、哑铃、弹力带这类不针对单一肌群的器械；它们的 targetMuscleIds 是空的，所以不会出现在任何肌群筛选下。",
    );
  } else if (target) {
    const targetOnly = all.filter((e) =>
      resolve(e.targetMuscleIds).some((m) => m.group === target),
    ).length;
    const groupLabel = MUSCLE_GROUPS.find((g) => g.id === target)?.label ?? target;
    emptyHints.push(
      targetOnly === 0
        ? `示例库里还没有针对「${groupLabel}」的器械——是内容缺口，不是筛选写错了。`
        : `针对「${groupLabel}」的器械有 ${targetOnly} 台，但都不在当前的阻力类型 / 难度条件下。`,
    );
  }
  if (resistance) {
    const n = all.filter((e) => e.resistanceType === resistance).length;
    emptyHints.push(
      `「${RESISTANCE_TYPE_LABELS[resistance]}」类共 ${n} 台，可能是另外两个条件把它们排掉了。`,
    );
  }
  if (level) {
    const n = all.filter((e) => e.difficulty === level).length;
    emptyHints.push(
      `标为「${DIFFICULTY_LABELS[level]}」的器械共 ${n} 台。难度说的是上手门槛，不是效果好坏——高阶器械本来就少，因为难度大多来自动作本身（负重、活动度），不来自器械。`,
    );
  }
  if (emptyHints.length === 0) {
    emptyHints.push("三个筛选条件同时成立时没有器械，逐个去掉一项试试。");
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        index="02"
        kicker="Equipment"
        title="健身器械"
        titleEn="Equipment Library"
        description="双轴检索：阻力类型 × 目标肌群。详情承载调节步骤、动作要点与安全注意。"
      />

      <DataStatus
        items={[
          { label: "台器械", value: all.length },
          { label: "种阻力类型", value: Object.keys(RESISTANCE_TYPE_LABELS).length },
          { label: "种形态", value: Object.keys(EQUIPMENT_FORM_LABELS).length },
          { label: "台通用载荷", value: genericCount },
        ]}
        note="「通用载荷」＝不针对单一肌群（杠铃、哑铃、弹力带）。把杠铃标成练胸是错的，所以它们的目标肌群为空。"
      />

      <section aria-label="筛选" className="divide-y divide-line border-y border-line">
        <FilterRow
          label="RESISTANCE 阻力"
          param="resistance"
          basePath={ROUTES.equipment}
          current={resistance ?? null}
          query={{ target, level }}
          options={RESISTANCE_ORDER.map((v) => ({ value: v, label: RESISTANCE_TYPE_LABELS[v] }))}
        />
        <FilterRow
          label="TARGET 目标"
          param="target"
          basePath={ROUTES.equipment}
          current={target ?? null}
          query={{ resistance, level }}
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
          query={{ resistance, target }}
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
        <div className="flex flex-col items-start gap-3 border border-dashed border-line p-8">
          <p className="text-[15px] text-ink">这个组合下没有器械。</p>
          <ul className="flex flex-col gap-2">
            {emptyHints.map((h) => (
              <li key={h} className="flex gap-2 text-[13px] leading-relaxed text-muted">
                <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 bg-accent" />
                <span>{h}</span>
              </li>
            ))}
          </ul>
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
