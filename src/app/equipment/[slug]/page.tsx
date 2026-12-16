import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SafetyNotes } from "@/components/ui/SafetyNotes";
import { EquipmentGlyph } from "@/components/atlas";
import {
  DIFFICULTY_LABELS,
  EQUIPMENT_FORM_LABELS,
  MOVEMENT_PATTERN_LABELS,
  RESISTANCE_TYPE_LABELS,
} from "@/domain";
import {
  getEquipmentById,
  getEquipmentBySlug,
  listEquipment,
  listExercisesForEquipment,
  resolveEquipment,
  resolvePrimaryMuscles,
  resolveTargetMuscles,
} from "@/data/repositories";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

export async function generateStaticParams() {
  const all = await listEquipment();
  return all.map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const equipment = await getEquipmentBySlug(slug);
  if (!equipment) return { title: "器械不存在" };
  return {
    title: `${equipment.nameZh}`,
    description: `${RESISTANCE_TYPE_LABELS[equipment.resistanceType]} · ${equipment.nameEn}：调节步骤、动作要点与安全注意。`,
    ...shareMetadata({
      title: `${equipment.nameZh} · EXERCISE`,
      description: `${RESISTANCE_TYPE_LABELS[equipment.resistanceType]} · ${equipment.nameEn}：调节步骤、动作要点与安全注意。`,
      card: "equipment",
    }),
  };
}

export default async function EquipmentDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const equipment = await getEquipmentBySlug(slug);
  if (!equipment) notFound();

  const [targetMuscles, exercises, alternatives] = await Promise.all([
    resolveTargetMuscles(equipment),
    listExercisesForEquipment(equipment.id),
    Promise.all(equipment.alternativeIds.map((id) => getEquipmentById(id))),
  ]);

  const resolvedAlternatives = alternatives.filter(
    (e): e is NonNullable<typeof e> => Boolean(e),
  );

  // 动作需要展开主发力肌群与所需器械名字——一次并行取好，页面不再回头查
  const exerciseViews = await Promise.all(
    exercises.map(async (x) => ({
      exercise: x,
      primary: await resolvePrimaryMuscles(x),
      tools: await resolveEquipment(x),
    })),
  );

  const generic = targetMuscles.length === 0;

  return (
    <article className="flex flex-col gap-9">
      <nav className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
        <Link href={ROUTES.equipment} className="hover:text-accent">
          ← 器械库
        </Link>
        <span aria-hidden className="text-muted">
          /
        </span>
        <span>{RESISTANCE_TYPE_LABELS[equipment.resistanceType]}</span>
        <span aria-hidden className="text-muted">
          /
        </span>
        <span className="text-ink">{EQUIPMENT_FORM_LABELS[equipment.form]}</span>
      </nav>

      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 flex-1">
            <h1 className="text-[clamp(40px,7vw,72px)] font-black leading-[0.95] tracking-[-0.03em] text-ink">
              {equipment.nameZh}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-muted">
                {equipment.nameEn}
              </span>
              <span className="border border-line px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted">
                {RESISTANCE_TYPE_LABELS[equipment.resistanceType]}
              </span>
              <span className="border border-line px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted">
                {EQUIPMENT_FORM_LABELS[equipment.form]}
              </span>
              <span className="border border-accent/40 px-1.5 py-0.5 font-mono text-[10px] leading-none text-accent">
                {DIFFICULTY_LABELS[equipment.difficulty]}
              </span>
              {!equipment.usage.verified && (
                <span
                  className="border border-accent/40 bg-accent/[0.06] px-1.5 py-0.5 font-mono text-[10px] leading-none text-accent"
                  title={equipment.usage.note ?? "编辑内容，非权威来源"}
                >
                  编辑内容
                </span>
              )}
            </div>
          </div>
          <figure className="flex shrink-0 flex-col items-center gap-2">
            <span className="flex size-[168px] items-center justify-center border border-line bg-surface/50 text-accent">
              <EquipmentGlyph form={equipment.form} size={132} decorative />
            </span>
            <figcaption className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              器械示意 · {EQUIPMENT_FORM_LABELS[equipment.form]}
            </figcaption>
          </figure>
        </div>
      </header>

      <div className="grid gap-9 border-t border-line pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-12">
        {/* 左列：怎么调、怎么用 */}
        <div className="flex flex-col gap-9">
          <section className="flex flex-col gap-3">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
              Setup · 调节步骤
            </h2>
            <ol className="flex flex-col divide-y divide-line/60">
              {equipment.setup.map((step, i) => (
                <li key={step} className="flex gap-3 py-2.5 first:pt-0">
                  <span className="mt-0.5 shrink-0 font-mono text-[11px] text-muted">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-[14px] leading-relaxed text-ink">{step}</span>
                </li>
              ))}
            </ol>
            {!equipment.usage.verified && (
              <p className="max-w-prose text-[12px] leading-relaxed text-muted">
                编辑整理，不是馆藏手册原文。
                {equipment.usage.note ? ` ${equipment.usage.note}` : ""}
              </p>
            )}
          </section>

          <SafetyNotes notes={equipment.safetyNotes} />

          <section className="flex flex-col gap-3">
            <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
              Targets · 目标肌群
            </h2>
            {generic ? (
              <p className="max-w-prose text-[13px] leading-relaxed text-muted">
                通用载荷：这台器械本身不决定练哪块肌肉，练到什么取决于你拿它做的动作。
                杠铃标成「练胸」是错的，所以这里留空而不是硬塞一个。
              </p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {targetMuscles.map((m) => (
                  <li key={m.id}>
                    <Link
                      href={ROUTES.muscle(m.slug)}
                      className="inline-block border border-line px-2 py-1 text-[12px] leading-none text-muted transition-colors hover:border-accent/60 hover:text-accent"
                    >
                      {m.nameZh}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* 右列：能拿它做什么 */}
        <div className="flex flex-col gap-9">
          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
                Exercises · 可用动作
              </h2>
              <span className="font-mono text-[11px] text-muted">{exerciseViews.length}</span>
            </div>
            {exerciseViews.length === 0 ? (
              <p className="text-[13px] leading-relaxed text-muted">
                示例数据里还没有用到这台器械的动作。是内容缺口，不是这台器械没用。
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-line/60">
                {exerciseViews.map(({ exercise, primary, tools }) => (
                  <li key={exercise.id}>
                    <Link
                      href={ROUTES.exercise(exercise.slug)}
                      className="flex items-start justify-between gap-4 py-2.5 transition-colors first:pt-0 hover:text-accent"
                    >
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium leading-tight text-ink">
                          {exercise.nameZh}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                          <span>{exercise.nameEn}</span>
                          <span aria-hidden className="text-muted">
                            [
                          </span>
                          <span>{tools.map((t) => t.nameZh).join(" / ")}</span>
                          <span aria-hidden className="text-muted">
                            ]
                          </span>
                        </p>
                        <p className="mt-1 text-[12px] text-muted">
                          主发力：{primary.map((m) => m.nameZh).join("、") || "—"}
                        </p>
                      </div>
                      <span className="shrink-0 whitespace-nowrap pt-0.5 font-mono text-[10px] text-muted">
                        {MOVEMENT_PATTERN_LABELS[exercise.pattern]} ·{" "}
                        {exercise.isCompound ? "复合" : "孤立"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="font-mono text-[10px] leading-relaxed text-muted">
              动作条目现在可点开——详情页有自己的模式/平面轴，这里只列与本台器械相关的部分。
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
                Alternatives · 可替代器械
              </h2>
              <span className="font-mono text-[11px] text-muted">
                {resolvedAlternatives.length}
              </span>
            </div>
            {resolvedAlternatives.length === 0 ? (
              <p className="text-[13px] leading-relaxed text-muted">
                没写替代方案。有些器械确实没有等价替代，硬凑一个反而误导。
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {resolvedAlternatives.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={ROUTES.equipmentItem(a.slug)}
                      className="flex items-baseline justify-between gap-3 border border-line px-3 py-2 transition-colors hover:border-accent/60 hover:bg-surface"
                    >
                      <span className="text-[13px] text-ink">{a.nameZh}</span>
                      <span className="font-mono text-[10px] text-muted">
                        {RESISTANCE_TYPE_LABELS[a.resistanceType]}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <footer className="border-t border-line pt-5">
        <p className="max-w-prose text-[13px] leading-relaxed text-muted">
          调节步骤与安全注意为示例内容，非医疗建议。上器械前请确认插销、卡扣与配重是否就位，
          拿不准就问场馆教练。详见{" "}
          <Link href={ROUTES.disclaimer} className="underline decoration-line underline-offset-4 hover:text-accent">
            免责声明
          </Link>
          。
        </p>
      </footer>
    </article>
  );
}
