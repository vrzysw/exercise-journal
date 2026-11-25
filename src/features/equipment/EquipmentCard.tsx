import Link from "next/link";
import {
  DIFFICULTY_LABELS,
  EQUIPMENT_FORM_LABELS,
  RESISTANCE_TYPE_LABELS,
  type Equipment,
  type Muscle,
} from "@/domain";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/cn";
import { EquipmentGlyph } from "@/components/atlas";

interface EquipmentCardProps {
  equipment: Equipment;
  /** 已由仓储解析的目标肌肉（列表页统一解析一次，卡片不自己查） */
  targetMuscles: readonly Muscle[];
}

export function EquipmentCard({ equipment, targetMuscles }: EquipmentCardProps) {
  const generic = targetMuscles.length === 0;

  return (
    <Link
      href={ROUTES.equipmentItem(equipment.slug)}
      className={cn(
        "group flex flex-1 min-h-[176px] flex-col justify-between gap-4 border border-line bg-surface/40 p-5",
        "transition-colors hover:border-accent/60 hover:bg-surface",
      )}
    >
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {RESISTANCE_TYPE_LABELS[equipment.resistanceType]} ·{" "}
            {EQUIPMENT_FORM_LABELS[equipment.form]}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <span className="border border-line px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted/80">
              {DIFFICULTY_LABELS[equipment.difficulty]}
            </span>
            {!equipment.usage.verified && (
              <span
                className="border border-accent/40 bg-accent/[0.06] px-1.5 py-0.5 font-mono text-[10px] leading-none text-accent/80"
                title={equipment.usage.note ?? "编辑内容，非权威来源"}
              >
                编辑内容
              </span>
            )}
          </span>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[20px] font-black leading-tight text-ink">{equipment.nameZh}</h3>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              {equipment.nameEn}
            </p>
          </div>
          <EquipmentGlyph
            form={equipment.form}
            size={46}
            decorative
            className="shrink-0 text-muted/60 transition-colors group-hover:text-muted"
          />
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        {generic ? (
          <span className="font-mono text-[11px] text-muted/70">通用载荷 · 不针对单一肌群</span>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {targetMuscles.slice(0, 3).map((m) => (
              <li
                key={m.id}
                className="border border-line px-1.5 py-0.5 text-[11px] leading-none text-muted"
              >
                {m.nameZh}
              </li>
            ))}
            {targetMuscles.length > 3 && (
              <li className="px-1 py-0.5 font-mono text-[11px] leading-none text-muted/60">
                +{targetMuscles.length - 3}
              </li>
            )}
          </ul>
        )}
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
