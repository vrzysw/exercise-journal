import Link from "next/link";
import {
  JOINT_ACTION_LABELS,
  LAYER_LABELS,
  MUSCLE_GROUPS,
  type Muscle,
} from "@/domain";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/cn";

const groupLabel = (m: Muscle): string =>
  MUSCLE_GROUPS.find((g) => g.id === m.group)?.label ?? m.group;

/**
 * 肌肉卡片。刻意**不显示**起止点摘要：那是详情页的内容。
 * 卡片只回答"这块肌肉叫什么、属于哪、可不可信"，
 * 列表页塞满解剖句子会让 10 条卡片变成一堵墙，反而更难找。
 */
export function MuscleCard({ muscle }: { muscle: Muscle }) {
  const verified = muscle.anatomy.verified;
  const actions = muscle.jointActions;
  const shown = actions.slice(0, 3);
  const rest = actions.length - shown.length;

  return (
    <Link
      href={ROUTES.muscle(muscle.slug)}
      className={cn(
        "group flex flex-1 min-h-[168px] flex-col justify-between gap-4 border border-line bg-surface/40 p-5",
        "transition-colors hover:border-accent/60 hover:bg-surface",
      )}
    >
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {groupLabel(muscle)} · {LAYER_LABELS[muscle.layer]}
          </span>
          <span
            className={cn(
              "shrink-0 border px-1.5 py-0.5 font-mono text-[10px] leading-none",
              verified
                ? "border-accent/50 text-accent"
                : "border-line text-muted",
            )}
            title={
              verified
                ? `出处：${muscle.anatomy.sourceRef?.label ?? "已校对"}`
                : (muscle.anatomy.note ?? "解剖字段待校对")
            }
          >
            {verified ? "已校对" : "待校对"}
          </span>
        </div>

        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[22px] font-black leading-tight text-ink">{muscle.nameZh}</h3>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              {muscle.nameEn}
            </p>
            {muscle.latinName && (
              <p className="mt-1 text-[12px] italic text-muted">{muscle.latinName}</p>
            )}
          </div>
          <span className="block h-[96px] w-[78px] shrink-0 overflow-hidden border border-line bg-surface/60">
            {/* 3D 渲染的静态缩略图：镜头对准这块肌肉，其余半透明 */}
            {/* 本地静态 260×320 压好的 JPEG，走 next/image 只会多一层包装 */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/muscles/thumbs/${muscle.slug}.jpg`}
              alt={`${muscle.nameZh} 在人体上的位置`}
              width={260}
              height={320}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          </span>
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        <ul className="flex flex-wrap gap-1.5">
          {shown.map((a) => (
            <li
              key={a}
              className="border border-line px-1.5 py-0.5 text-[11px] leading-none text-muted"
            >
              {JOINT_ACTION_LABELS[a]}
            </li>
          ))}
          {rest > 0 && (
            <li className="px-1 py-0.5 font-mono text-[11px] leading-none text-muted">
              +{rest}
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
