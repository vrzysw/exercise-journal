import type { Muscle } from "@/domain";
import { MuscleCard } from "./MuscleCard";

interface MuscleGroupSectionProps {
  label: string;
  labelEn: string;
  muscles: readonly Muscle[];
}

/** 一个肌群 = 一个小标题 + 卡片网格。肌群之间用留白分隔，不用盒子套盒子。 */
export function MuscleGroupSection({ label, labelEn, muscles }: MuscleGroupSectionProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
        <h2 className="flex items-baseline gap-2">
          <span className="text-[16px] font-bold text-ink">{label}</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {labelEn}
          </span>
        </h2>
        <span className="font-mono text-[11px] text-muted">{muscles.length}</span>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {muscles.map((m) => (
          <li key={m.id} className="flex">
            <MuscleCard muscle={m} />
          </li>
        ))}
      </ul>
    </section>
  );
}
