"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

import type { MuscleGroupId } from "@/domain";
import { cn } from "@/lib/cn";

import {
  ATLAS_VIEW_HEIGHT,
  ATLAS_VIEWS,
  ATLAS_VIEW_IDS,
  type AtlasMuscleVM,
  type AtlasView,
  type AtlasViewId,
  viewHintForMuscle,
} from "@/components/atlas/atlas-views.data";
import type { PartShape } from "@/components/atlas/muscle-map.data";
import { GROUP_LABELS } from "@/components/atlas/muscle-map.data";

const VIEW_INDEX: Readonly<Record<AtlasViewId, number>> = {
  front: 0,
  side: 1,
  back: 2,
};

/** 拖拽超过这个水平距离就切一面；低于它当作误触。 */
const DRAG_THRESHOLD = 48;

/** 立方体半边长，等于舞台宽度的一半（舞台最大 260px）。 */
const FACE_DEPTH = 130;

export interface MuscleAtlasViewerProps {
  muscles: readonly AtlasMuscleVM[];
  selectedSlug: string | null;
}

/**
 * /muscles/atlas 的三视图视图器（M9-7）。
 *
 * 为什么是「三面叠放 + rotateY」而不是真 3D：
 * 本版只做搜索与信息壳，高亮到肌群级；真 3D（单块肌肉）留给后续阶段。
 * 三个 SVG 面围成一个立方体，转舞台而不是重新挂载 DOM——过渡由 CSS 完成，
 * prefers-reduced-motion 下 Tailwind 的 motion-reduce:transition-none 直接切面。
 */
export function MuscleAtlasViewer({ muscles, selectedSlug }: MuscleAtlasViewerProps) {
  const selected = useMemo(
    () => muscles.find((muscle) => muscle.slug === selectedSlug) ?? null,
    [muscles, selectedSlug],
  );
  const preferredView = selected ? viewHintForMuscle(selected).preferredView : "front";

  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState<AtlasViewId>(preferredView);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setHydrated(true);
  }, []);

  // 选中另一块肌肉时，默认切到它的最佳视角；同一块肌肉不打断用户手动切换。
  useEffect(() => {
    setView(preferredView);
  }, [preferredView, selectedSlug]);

  const moveView = useCallback((delta: 1 | -1) => {
    setView((current) => {
      const next = (VIEW_INDEX[current] + delta + ATLAS_VIEW_IDS.length) % ATLAS_VIEW_IDS.length;
      return ATLAS_VIEW_IDS[next];
    });
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    dragRef.current = { x: event.clientX, y: event.clientY };
    if (typeof event.currentTarget.setPointerCapture === "function") {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = dragRef.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < DRAG_THRESHOLD || Math.abs(dx) < Math.abs(dy)) return;
    moveView(dx > 0 ? -1 : 1);
    dragRef.current = { x: event.clientX, y: event.clientY };
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      moveView(-1);
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      moveView(1);
    }
  };

  const currentView = ATLAS_VIEWS[VIEW_INDEX[view]];
  const groupLabel = selected ? GROUP_LABELS[selected.group] : null;
  const ariaLabel = selected
    ? `肌肉图谱：当前视角${currentView.label}，高亮${groupLabel}（${selected.nameZh}）`
    : `肌肉图谱：当前视角${currentView.label}，未高亮肌肉`;

  return (
    <section
      role="group"
      aria-label={ariaLabel}
      tabIndex={0}
      data-atlas-viewer
      data-hydrated={hydrated ? "true" : undefined}
      data-atlas-view={view}
      data-highlight={selected?.group ?? "none"}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
      onKeyDown={handleKeyDown}
      className="flex touch-pan-y flex-col gap-4 border border-line bg-surface/30 p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">
          Views · 三视图
        </p>
        <p className="text-[11px] text-muted" aria-hidden="true">
          拖动 / ← → 切面
        </p>
      </div>

      <div role="group" aria-label="切换视角" className="flex flex-wrap gap-1.5">
        {ATLAS_VIEWS.map((item) => {
          const pressed = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={pressed}
              data-atlas-view-button={item.id}
              onClick={() => setView(item.id)}
              className={cn(
                "border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors",
                pressed
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-line text-muted hover:border-accent/60 hover:text-ink",
              )}
            >
              {item.label}
              <span className="ml-1.5 text-muted">{item.labelEn}</span>
            </button>
          );
        })}
      </div>

      <div
        className="relative mx-auto w-full max-w-[260px]"
        style={{ perspective: "1100px" }}
      >
        <div
          data-atlas-stage
          className="relative aspect-[2/3] w-full transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{
            transformStyle: "preserve-3d",
            transform: `rotateY(${-VIEW_INDEX[view] * 90}deg)`,
          }}
        >
          {ATLAS_VIEWS.map((item, index) => (
            <div
              key={item.id}
              className="absolute inset-0"
              style={{
                transform: `rotateY(${index * 90}deg) translateZ(${FACE_DEPTH}px)`,
                backfaceVisibility: "hidden",
              }}
              aria-hidden="true"
            >
              <AtlasFace view={item} activeGroup={selected?.group} />
            </div>
          ))}
        </div>
      </div>

      <div className="text-center">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
          {currentView.label} / {currentView.labelEn}
        </p>
        <p className="mt-1 text-[13px] text-ink">
          {selected ? `${selected.nameZh} · ${groupLabel}` : "未选肌肉"}
        </p>
        <p className="mt-1 text-[10px] leading-relaxed text-muted">
          示意图：只表示肌群位置，不表示肌肉形态
        </p>
      </div>
    </section>
  );
}

function AtlasFace({
  view,
  activeGroup,
}: {
  view: AtlasView;
  activeGroup?: MuscleGroupId;
}) {
  return (
    <svg
      viewBox="0 0 160 240"
      width="100%"
      height="100%"
      aria-hidden="true"
      focusable="false"
      data-atlas-face={view.id}
    >
      <circle
        cx={view.head.cx}
        cy={view.head.cy}
        r={view.head.r}
        fill="transparent"
        stroke="rgb(var(--line-strong))"
        strokeWidth={1.2}
      />
      {view.midline ? (
        <line
          x1={80}
          y1={view.head.cy + view.head.r + 2}
          x2={80}
          y2={ATLAS_VIEW_HEIGHT - 8}
          stroke="rgb(var(--line))"
          strokeWidth={0.8}
          strokeDasharray="2 4"
        />
      ) : null}
      {view.parts.map((part) => (
        <PartNode
          key={part.id}
          id={part.id}
          group={part.group}
          shape={part.shape}
          active={activeGroup === part.group}
        />
      ))}
    </svg>
  );
}

function PartNode({
  id,
  group,
  shape,
  active,
}: {
  id: string;
  group: MuscleGroupId;
  shape: PartShape;
  active: boolean;
}) {
  const common = {
    fill: active ? "rgb(var(--accent) / 0.24)" : "rgb(var(--surface) / 0.35)",
    stroke: active ? "rgb(var(--accent))" : "rgb(var(--line-strong))",
    strokeWidth: active ? 1.8 : 1.1,
    "data-atlas-part": id,
    "data-atlas-part-group": group,
    "data-active": active ? "true" : "false",
  } as const;

  if (shape.kind === "circle") {
    return <circle cx={shape.cx} cy={shape.cy} r={shape.r} {...common} />;
  }
  return (
    <rect
      x={shape.x}
      y={shape.y}
      width={shape.w}
      height={shape.h}
      rx={shape.rx ?? 0}
      {...common}
    />
  );
}
