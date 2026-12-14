import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SafetyNotes } from "@/components/ui/SafetyNotes";
import {
  DIFFICULTY_LABELS,
  MOVEMENT_PATTERN_LABELS,
  MOVEMENT_PLANE_LABELS,
  RESISTANCE_TYPE_LABELS,
} from "@/domain";
import {
  getExerciseBySlug,
  listExercises,
  resolveEquipment,
  resolvePrimaryMuscles,
  resolveSecondaryMuscles,
} from "@/data/repositories";
import { ExerciseRecordsLazy } from "@/features/journal/ExerciseRecordsLazy";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

export async function generateStaticParams() {
  const all = await listExercises();
  return all.map((x) => ({ slug: x.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const exercise = await getExerciseBySlug(slug);
  if (!exercise) return { title: "动作不存在" };
  return {
    title: exercise.nameZh,
    description: `${MOVEMENT_PATTERN_LABELS[exercise.pattern]} · ${exercise.nameEn}：动作要点、主发力肌群与安全注意。`,
    ...shareMetadata({
      title: `${exercise.nameZh} · EXERCISE`,
      description: `${MOVEMENT_PATTERN_LABELS[exercise.pattern]} · ${exercise.nameEn}：动作要点、主发力肌群与安全注意。`,
      card: "exercises",
    }),
  };
}

export default async function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const exercise = await getExerciseBySlug(slug);
  if (!exercise) notFound();

  const [primary, secondary, tools] = await Promise.all([
    resolvePrimaryMuscles(exercise),
    resolveSecondaryMuscles(exercise),
    resolveEquipment(exercise),
  ]);

  return (
    <article className="flex flex-col gap-9">
      <nav className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
        <Link href={ROUTES.exercises} className="hover:text-accent">
          ← 动作库
        </Link>
        <span aria-hidden className="text-muted">
          /
        </span>
        <span>{MOVEMENT_PATTERN_LABELS[exercise.pattern]}</span>
        <span aria-hidden className="text-muted">
          /
        </span>
        <span className="text-ink">{exercise.isCompound ? "复合动作" : "孤立动作"}</span>
      </nav>

      <header className="flex flex-col gap-4">
        <h1 className="text-[clamp(40px,7vw,72px)] font-black leading-[0.95] tracking-[-0.03em] text-ink">
          {exercise.nameZh}
        </h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-muted">
            {exercise.nameEn}
          </span>
          {[
            MOVEMENT_PATTERN_LABELS[exercise.pattern],
            MOVEMENT_PLANE_LABELS[exercise.plane],
            exercise.isCompound ? "复合" : "孤立",
            DIFFICULTY_LABELS[exercise.difficulty],
          ].map((label) => (
            <span
              key={label}
              className="border border-line px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted"
            >
              {label}
            </span>
          ))}
          {!exercise.data.verified && (
            <span className="border border-accent/50 px-1.5 py-0.5 font-mono text-[10px] leading-none text-accent">
              编辑内容
            </span>
          )}
        </div>
      </header>

      <div className="grid gap-9 border-t border-line pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-12">
        {/* 左列：怎么做 */}
        <div className="flex flex-col gap-9">
          <section className="flex flex-col gap-3">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
              Execution · 动作要点
            </h2>
            <ol className="flex flex-col divide-y divide-line/60">
              {exercise.instructions.map((step, i) => (
                <li key={step} className="flex gap-3 py-2.5 first:pt-0">
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] text-muted">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[14px] leading-relaxed text-ink">{step}</span>
                </li>
              ))}
            </ol>
            {!exercise.data.verified && (
              <p className="text-[12px] leading-relaxed text-muted">
                这些要领是编辑整理的通用做法，不是某本教材的原文，所以标「编辑内容」。
                {exercise.data.note ? `${exercise.data.note}。` : ""}
              </p>
            )}
          </section>

          <SafetyNotes notes={exercise.safetyNotes} />
        </div>

        {/* 右列：练到哪里、用什么 */}
        <div className="flex flex-col gap-9">
          <section className="flex flex-col gap-3">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
              Muscles · 发力分配
            </h2>
            <div className="flex flex-col gap-3">
              <MuscleRow label="主发力" muscles={primary} tone="strong" />
              <MuscleRow label="协同" muscles={secondary} tone="muted" />
            </div>
            <p className="text-[12px] leading-relaxed text-muted">
              主发力 ≠ 唯一发力。这里只区分「决定动作成败的那块」与「同时参与的那几块」，
              不排百分比——没有实测就没有百分比，编一个数字比不给更糟。
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
                Equipment · 所需器械
              </h2>
              <span className="font-mono text-[11px] text-muted">{tools.length}</span>
            </div>
            {tools.length === 0 ? (
              <p className="text-[13px] leading-relaxed text-muted">
                徒手动作，不需要器械。
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {tools.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={ROUTES.equipmentItem(t.slug)}
                      className="flex items-baseline justify-between gap-3 border border-line px-3 py-2 transition-colors hover:border-accent/60 hover:bg-surface"
                    >
                      <span className="text-[13px] text-ink">{t.nameZh}</span>
                      <span className="font-mono text-[10px] text-muted">
                        {RESISTANCE_TYPE_LABELS[t.resistanceType]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* 知识与个人数据的唯一交叉点：左边讲怎么做，这里说「我做到多少」 */}
      <ExerciseRecordsLazy exerciseId={exercise.id} exerciseNameZh={exercise.nameZh} />

      <footer className="border-t border-line pt-5">
        <p className="max-w-prose text-[13px] leading-relaxed text-muted">
          动作要点为示例内容，非医疗建议，也不构成训练计划。有伤病史、术后或慢性病请先咨询医生或
          物理治疗师。详见{" "}
          <Link
            href={ROUTES.disclaimer}
            className="underline decoration-line underline-offset-4 hover:text-accent"
          >
            免责声明
          </Link>
          。
        </p>
      </footer>
    </article>
  );
}

function MuscleRow({
  label,
  muscles,
  tone,
}: {
  label: string;
  muscles: readonly { id: string; slug: string; nameZh: string }[];
  tone: "strong" | "muted";
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-12 shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
        {label}
      </span>
      {muscles.length === 0 ? (
        <span className="text-[12px] text-muted">—</span>
      ) : (
        muscles.map((m) => (
          <Link
            key={m.id}
            href={ROUTES.muscle(m.slug)}
            className={
              tone === "strong"
                ? "inline-block border border-accent/40 px-2 py-1 text-[12px] leading-none text-accent transition-colors hover:bg-accent/10"
                : "inline-block border border-line px-2 py-1 text-[12px] leading-none text-muted transition-colors hover:border-accent/60 hover:text-accent"
            }
          >
            {m.nameZh}
          </Link>
        ))
      )}
    </div>
  );
}
