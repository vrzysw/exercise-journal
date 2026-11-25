import Link from "next/link";
import {
  MOVEMENT_PATTERN_LABELS,
  MOVEMENT_PLANE_LABELS,
  type Exercise,
  type Muscle,
} from "@/domain";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/cn";

interface ExerciseCardProps {
  exercise: Exercise;
  /** 已由列表页解析的主发力肌群 */
  primary: readonly Muscle[];
}

export function ExerciseCard({ exercise, primary }: ExerciseCardProps) {
  return (
    <Link
      href={ROUTES.exercise(exercise.slug)}
      className={cn(
        "group flex flex-1 min-h-[168px] flex-col justify-between gap-4 border border-line bg-surface/40 p-5",
        "transition-colors hover:border-accent/60 hover:bg-surface",
      )}
    >
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {MOVEMENT_PATTERN_LABELS[exercise.pattern]} · {MOVEMENT_PLANE_LABELS[exercise.plane]}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <span className="border border-line px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted/80">
              {exercise.isCompound ? "复合" : "孤立"}
            </span>
            {!exercise.data.verified && (
              <span
                className="border border-accent/40 px-1.5 py-0.5 font-mono text-[10px] leading-none text-accent/80"
                title={exercise.data.note ?? "编辑内容，非权威来源"}
              >
                编辑内容
              </span>
            )}
          </div>
        </div>

        <h3 className="text-[20px] font-black leading-tight text-ink">{exercise.nameZh}</h3>
        <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
          {exercise.nameEn}
        </p>
      </div>

      <div className="flex items-end justify-between gap-3">
        <ul className="flex flex-wrap gap-1.5">
          {primary.slice(0, 3).map((m) => (
            <li
              key={m.id}
              className="border border-line px-1.5 py-0.5 text-[11px] leading-none text-muted"
            >
              {m.nameZh}
            </li>
          ))}
          {primary.length > 3 && (
            <li className="px-1 py-0.5 font-mono text-[11px] leading-none text-muted/60">
              +{primary.length - 3}
            </li>
          )}
        </ul>
        <span
          aria-hidden
          className="font-mono text-[13px] text-muted transition-transform group-hover:translate-x-1 group-hover:text-accent"
        >
          →
        </span>
      </div>
    </Link>
  );
}
