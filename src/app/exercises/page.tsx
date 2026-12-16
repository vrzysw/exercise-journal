import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { FilterRow } from "@/components/ui/FilterRow";
import { DataStatus } from "@/components/ui/DataStatus";
import { ExerciseCard } from "@/features/exercises";
import {
  DIFFICULTY_LABELS,
  MUSCLE_GROUPS,
  MOVEMENT_PATTERN_LABELS,
  MOVEMENT_PLANE_LABELS,
  type Difficulty,
  type MovementPattern,
  type Muscle,
  type MuscleGroupId,
} from "@/domain";
import { listExercises, resolvePrimaryMuscles } from "@/data/repositories";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

const EXERCISES_DESCRIPTION =
  "按运动模式与主发力肌群检索动作：关节轨迹、动作要点与安全注意。";

export const metadata: Metadata = {
  title: "动作库",
  description: EXERCISES_DESCRIPTION,
  ...shareMetadata({ title: "动作库 · EXERCISE", description: EXERCISES_DESCRIPTION, card: "exercises" }),
};

type SearchParams = { pattern?: string; group?: string; level?: string };

const isPattern = (v: string | undefined): v is MovementPattern =>
  !!v && v in MOVEMENT_PATTERN_LABELS;
const isGroup = (v: string | undefined): v is MuscleGroupId =>
  !!v && MUSCLE_GROUPS.some((g) => g.id === v);
const isLevel = (v: string | undefined): v is Difficulty => !!v && v in DIFFICULTY_LABELS;

/** 模式展示顺序：按训练日的自然编排（推→拉→蹲→铰链→行走→旋转） */
const PATTERN_ORDER: MovementPattern[] = ["push", "pull", "squat", "hinge", "carry", "rotate"];

export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;

  const pattern = isPattern(sp.pattern) ? sp.pattern : undefined;
  const group = isGroup(sp.group) ? sp.group : undefined;
  const level = isLevel(sp.level) ? sp.level : undefined;

  const all = await listExercises();

  // 主发力肌群一次解析完，筛选与卡片共用
  const views = await Promise.all(
    all.map(async (x) => ({ exercise: x, primary: await resolvePrimaryMuscles(x) })),
  );

  const groupsOf = (primary: readonly Muscle[]) => primary.map((m) => m.group);

  const filtered = views.filter(({ exercise, primary }) => {
    if (pattern && exercise.pattern !== pattern) return false;
    if (level && exercise.difficulty !== level) return false;
    if (group && !groupsOf(primary).includes(group)) return false;
    return true;
  }).sort((a, b) => {
    // 主排序：模式；次排序：复合动作在前（复合动作更值得先看）
    const p = PATTERN_ORDER.indexOf(a.exercise.pattern) - PATTERN_ORDER.indexOf(b.exercise.pattern);
    if (p !== 0) return p;
    return Number(b.exercise.isCompound) - Number(a.exercise.isCompound);
  });

  const compoundCount = all.filter((x) => x.isCompound).length;
  const hasFilter = Boolean(pattern || group || level);

  // 按模式分组（沿用肌肉页/器械页"分组 + 组头"的读法，三页一致）
  const sections = PATTERN_ORDER.map((p) => ({
    pattern: p,
    items: filtered.filter((v) => v.exercise.pattern === p),
  })).filter((s) => s.items.length > 0);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        kicker="Exercise · 附属库"
        title="动作库"
        titleEn="Exercise Library"
        description="肌肉说「哪块」，器械说「用什么」，动作才是把两者接起来的那一环：模式、关节轨迹、要点与风险。"
      />

      <DataStatus
        items={[
          { label: "个动作", value: all.length },
          { label: "种运动模式", value: PATTERN_ORDER.length },
          { label: "个复合动作", value: compoundCount },
          { label: "个孤立动作", value: all.length - compoundCount },
        ]}
        note="动作库是四大方向之外的附属库，不占导航入口——但它同时被肌肉页与器械页引用，所以值得单开一页。"
      />

      <section aria-label="筛选" className="divide-y divide-line border-y border-line">
        <FilterRow
          label="PATTERN 模式"
          param="pattern"
          basePath={ROUTES.exercises}
          current={pattern ?? null}
          query={{ group, level }}
          options={PATTERN_ORDER.map((v) => ({ value: v, label: MOVEMENT_PATTERN_LABELS[v] }))}
        />
        <FilterRow
          label="MUSCLE 主发力"
          param="group"
          basePath={ROUTES.exercises}
          current={group ?? null}
          query={{ pattern, level }}
          options={MUSCLE_GROUPS.map((g) => ({ value: g.id, label: g.label }))}
        />
        <FilterRow
          label="LEVEL 难度"
          param="level"
          basePath={ROUTES.exercises}
          current={level ?? null}
          query={{ pattern, group }}
          options={Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }))}
        />
      </section>

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-[13px] text-muted">
          共 <span className="font-mono text-ink">{filtered.length}</span> 个动作
          {hasFilter && <span className="text-muted"> · 已筛选</span>}
        </p>
        {hasFilter && (
          <Link
            href={ROUTES.exercises}
            className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted underline decoration-line underline-offset-4 hover:text-accent"
          >
            清除筛选 ×
          </Link>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-start gap-3 border border-dashed border-line p-8">
          <p className="text-[15px] text-ink">这个组合下没有动作。</p>
          <p className="text-[13px] leading-relaxed text-muted">
            「主发力」按动作的主要肌群归类——一块肌肉可以属于不同肌群，但一个动作的主发力只算
            primaryMuscleIds，不算协同。所以想找「练背的动作」时，拉类动作不会因为斜方肌没标而漏掉，
            但硬拉会出现在髋/腿下而不是背下。
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-7">
          {sections.map((section) => (
            <section key={section.pattern} className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
                <h2 className="flex items-baseline gap-2">
                  <span className="text-[17px] font-bold tracking-tight text-ink">
                    {MOVEMENT_PATTERN_LABELS[section.pattern]}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                    {section.pattern}
                  </span>
                </h2>
                <span className="font-mono text-[11px] text-muted">{section.items.length}</span>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {section.items.map(({ exercise, primary }) => (
                  <li key={exercise.id} className="flex">
                    <ExerciseCard exercise={exercise} primary={primary} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
        plane = {Object.values(MOVEMENT_PLANE_LABELS).join(" / ")} · 只作展示，暂不参与筛选
      </p>
    </div>
  );
}
