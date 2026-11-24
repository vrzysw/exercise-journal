import { RESISTANCE_TYPE_LABELS, type Equipment, type Muscle } from "@/domain";
import { EquipmentCard } from "./EquipmentCard";

interface EquipmentSectionProps {
  type: Equipment["resistanceType"];
  items: readonly { equipment: Equipment; targetMuscles: readonly Muscle[] }[];
}

/** 一个阻力类型 = 一个小标题 + 卡片网格 */
export function EquipmentSection({ type, items }: EquipmentSectionProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
        <h2 className="flex items-baseline gap-2">
          <span className="text-[16px] font-bold text-ink">{RESISTANCE_TYPE_LABELS[type]}</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {type}
          </span>
        </h2>
        <span className="font-mono text-[11px] text-muted">{items.length}</span>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map(({ equipment, targetMuscles }) => (
          <li key={equipment.id} className="flex">
            <EquipmentCard equipment={equipment} targetMuscles={targetMuscles} />
          </li>
        ))}
      </ul>
    </section>
  );
}
