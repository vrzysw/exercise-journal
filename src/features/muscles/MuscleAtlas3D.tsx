"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { AtlasMuscleVM } from "@/components/atlas/atlas-views.data";

import type { AtlasEngine, AtlasMode, AtlasViewName } from "./atlas-3d-engine";

type Phase = "idle" | "loading" | "ready" | "error" | "unsupported";

const MODE_OPTIONS: { id: AtlasMode; label: string; hint: string }[] = [
  { id: "skin", label: "皮肤", hint: "完整人体外观" },
  { id: "xray", label: "透视", hint: "皮肤半透明，看肌肉" },
  { id: "muscles", label: "肌肉", hint: "只看肌肉层" },
];

const VIEW_OPTIONS: { id: AtlasViewName; label: string }[] = [
  { id: "front", label: "正面" },
  { id: "back", label: "背面" },
  { id: "left", label: "左视" },
  { id: "right", label: "右视" },
];

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * 骨架演示用的固定姿势（弧度，XYZ 欧拉角，骨骼名按 `thigh-l` 归一化）。
 * 现在是一个「屈膝半蹲」，只为证明骨骼真的能带动网格；真接训练动作时
 * 用同一套 setPose 逐帧喂关键帧即可。
 */
const DEMO_POSE: Record<string, [number, number, number]> = {
  "thigh-l": [0.75, 0, 0],
  "thigh-r": [0.75, 0, 0],
  "shin-l": [-1.5, 0, 0],
  "shin-r": [-1.5, 0, 0],
  "foot-l": [0.75, 0, 0],
  "foot-r": [0.75, 0, 0],
};

/**
 * 3D 肌肉解剖台。
 *
 * 交互：拖动旋转 / 滚轮缩放 / 双击复位 / 点肌肉选中 / 方向键也能转。
 * 数据：`selectedSlug` 由 URL 的 `?focus=` 决定，选中后写回 URL，
 *       右侧信息卡与三视图跟着刷新——这样以后接动作、器械、个人记录时，
 *       只要读同一个 slug 就能联动，不需要再维护一份选中状态。
 */
export function MuscleAtlas3D({
  muscles,
  selectedSlug,
  highlightSlugs = null,
}: {
  muscles: readonly AtlasMuscleVM[];
  selectedSlug: string | null;
  /** 整组高亮（按锻炼部位搜索）：不给镜头、不写 URL，只点亮这几块。 */
  highlightSlugs?: readonly string[] | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AtlasEngine | null>(null);
  const hoverLabelRef = useRef<HTMLDivElement | null>(null);
  const selectedSlugRef = useRef<string | null>(selectedSlug);
  const highlightSlugsRef = useRef<readonly string[] | null>(highlightSlugs);
  const selectRef = useRef<(slug: string | null) => void>(() => undefined);

  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState({ ratio: 0, loaded: 0, total: 0 });
  const [mode, setMode] = useState<AtlasMode>("skin");
  const [view, setView] = useState<AtlasViewName>("front");
  const [autoRotate, setAutoRotate] = useState(true);
  const [posed, setPosed] = useState(false);
  const [hover, setHover] = useState<{ slug: string; x: number; y: number } | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [failure, setFailure] = useState("");
  const [modelInfo, setModelInfo] = useState<{ triangles: number; nodes: number } | null>(null);
  const [requested, setRequested] = useState(false);
  const [started, setStarted] = useState(false);

  const muscleBySlug = useMemo(() => {
    const map = new Map<string, AtlasMuscleVM>();
    for (const muscle of muscles) map.set(muscle.slug, muscle);
    return map;
  }, [muscles]);

  const hovered = hover ? muscleBySlug.get(hover.slug) ?? null : null;

  selectedSlugRef.current = selectedSlug;
  highlightSlugsRef.current = highlightSlugs;

  const select = useCallback(
    (slug: string | null) => {
      const href = slug ? `${pathname}?focus=${encodeURIComponent(slug)}` : pathname;
      router.replace(href, { scroll: false });
    },
    [pathname, router],
  );

  selectRef.current = select;

  // 进入视口再加载：三视图和搜索仍然先可用，模型不抢首屏带宽。
  useEffect(() => {
    const node = mountRef.current;
    if (!node || requested) return;
    // 深链接例外：URL 已经指定了「看哪块肌肉 / 哪一组」，用户意图明确，
    // 不必再等他滚到解剖台——否则 ?focus= 打开后停在「准备中」，像坏了。
    if (selectedSlug || (highlightSlugs && highlightSlugs.length > 0)) {
      setRequested(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRequested(true);
          observer.disconnect();
        }
      },
      { threshold: 0.01 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [requested, selectedSlug, highlightSlugs]);

  useEffect(() => {
    if (!requested) return;
    if (!hasWebGL()) {
      setPhase("unsupported");
      return;
    }
    setStarted(true);
    setPhase("loading");
  }, [requested]);

  useEffect(() => {
    if (!started) return;
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;

    void (async () => {
      try {
        const { createAtlasEngine } = await import("./atlas-3d-engine");
        if (cancelled) return;
        const reducedMotion =
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const engine = await createAtlasEngine({
          container,
          reducedMotion,
          onProgress: (ratio, loaded, total) => {
            if (cancelled) return;
            setProgress((previous) =>
              previous.ratio > ratio + 0.08 || ratio >= 1 ? previous : { ratio, loaded, total },
            );
          },
          onReady: (info) => {
            if (cancelled) return;
            setModelInfo(info);
            setPhase("ready");
          },
          onError: (error) => {
            if (cancelled) return;
            setFailure(error.message);
            setPhase("error");
          },
          onHover: (slug, x, y) => {
            if (cancelled) return;
            setHover(slug ? { slug, x, y } : null);
          },
          onPick: (slug) => {
            if (cancelled) return;
            selectRef.current(slug);
          },
          onModeChange: (next) => {
            if (cancelled) return;
            setMode(next);
          },
        });

        if (cancelled) {
          engine.dispose();
          return;
        }
        engineRef.current = engine;
        const initialHighlight = highlightSlugsRef.current;
        if (initialHighlight && initialHighlight.length > 0) {
          engine.setHighlight(initialHighlight);
        } else {
          engine.setFocus(selectedSlugRef.current, { animate: false });
        }
      } catch (error: unknown) {
        if (cancelled) return;
        const message = error instanceof Error ? error.message : String(error);
        setFailure(message);
        setPhase("error");
        console.warn("[atlas] 3D 解剖台加载失败：", message);
      }
    })();

    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [started]);

  const highlightKey = highlightSlugs ? highlightSlugs.join(",") : "";

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (highlightKey) {
      engine.setHighlight(highlightKey.split(","));
      return;
    }
    engine.setFocus(selectedSlug, { animate: true });
    if (selectedSlug) setView("front");
    // phase 也要进依赖：引擎刚 ready 时 ref 才有值，否则整组高亮会被
    // 首帧的空 ref 吞掉（材质退回普通肌肉色、身体却已经进了透视）。
  }, [selectedSlug, highlightKey, phase]);

  useEffect(() => {
    engineRef.current?.setMode(mode);
  }, [mode]);

  // 骨架演示：先用一个固定的「屈膝半蹲」证明骨骼是活的，
  // 以后接真实动作时把 DEMO_POSE 换成逐帧关键帧即可。
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || phase !== "ready") return;
    if (posed) engine.setPose(DEMO_POSE);
    else engine.clearPose();
  }, [posed, phase]);

  useEffect(() => {
    engineRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => undefined);
    } else {
      void stage.requestFullscreen?.().catch(() => undefined);
    }
  };

  const chooseMode = (next: AtlasMode) => {
    setMode(next);
  };

  const chooseView = (next: AtlasViewName) => {
    setView(next);
    engineRef.current?.setView(next);
  };

  const reset = () => {
    engineRef.current?.reset();
    setView("front");
    setPosed(false);
    engineRef.current?.setAutoRotate(autoRotate);
    if (selectedSlug || (highlightSlugs && highlightSlugs.length > 0)) select(null);
  };

  const moveHoverLabel = (event: React.PointerEvent<HTMLDivElement>) => {
    const label = hoverLabelRef.current;
    if (!label) return;
    const rect = event.currentTarget.getBoundingClientRect();
    label.style.left = `${event.clientX - rect.left}px`;
    label.style.top = `${event.clientY - rect.top}px`;
  };

  const phaseLabel =
    phase === "loading"
      ? "正在加载"
      : phase === "ready"
        ? "拖动旋转 · 滚轮缩放 · 点肌肉选中"
        : phase === "unsupported"
          ? "当前浏览器没有 WebGL"
          : phase === "error"
            ? "三维模型没加载出来"
            : "准备中";

  return (
    <div
      ref={stageRef}
      data-atlas-3d
      data-atlas-3d-phase={phase}
      data-atlas-3d-mode={mode}
      data-atlas-3d-focus={selectedSlug ?? "none"}
      data-atlas-3d-group={highlightKey ? String(highlightSlugs?.length ?? 0) : "none"}
      data-atlas-3d-pose={posed ? "demo" : "rest"}
      className={`relative isolate flex flex-col overflow-hidden border border-line bg-[radial-gradient(125%_95%_at_50%_0%,rgb(var(--surface-2))_0%,rgb(var(--surface))_46%,rgb(var(--bg))_100%)] ${
        fullscreen ? "h-screen" : ""
      }`}
      style={fullscreen ? undefined : { height: "clamp(460px, 74vh, 780px)" }}
    >
      {/* 顶部控制条：故意做成独立一条，不压在模型头上 */}
      <div className="relative z-30 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-line bg-surface/70 px-2 py-1.5 backdrop-blur-sm sm:gap-x-3 sm:gap-y-1.5 sm:px-3 sm:py-2">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0">
          <p className="hidden font-mono text-[9px] uppercase tracking-[0.2em] text-accent sm:block">
            Interactive · 3D
          </p>
          <p className="text-[13px] font-black tracking-tight text-ink">解剖台</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
            Z-Anatomy
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-1.5">
          <div
            role="group"
            aria-label="显示模式"
            className="flex overflow-hidden border border-line bg-surface/85 backdrop-blur-sm"
          >
            {MODE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                title={option.hint}
                aria-pressed={mode === option.id}
                data-atlas-3d-mode-button={option.id}
                onClick={() => chooseMode(option.id)}
                className={`tap px-2 py-1 text-[10.5px] transition-colors sm:px-2.5 sm:py-1.5 sm:text-[11px] ${
                  mode === option.id
                    ? "bg-accent text-accent-ink"
                    : "text-muted hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="视角"
            className="flex overflow-hidden border border-line bg-surface/85 backdrop-blur-sm"
          >
            {VIEW_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={view === option.id}
                data-atlas-3d-view-button={option.id}
                onClick={() => chooseView(option.id)}
                className={`tap px-2 py-1 text-[10.5px] transition-colors sm:px-2.5 sm:py-1.5 sm:text-[11px] ${
                  view === option.id ? "text-accent" : "text-muted hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-atlas-3d-auto
            aria-pressed={autoRotate}
            onClick={() => setAutoRotate((value) => !value)}
            className={`tap border px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
              autoRotate
                ? "border-accent text-accent"
                : "border-line text-muted hover:text-ink"
            } bg-surface/85 backdrop-blur-sm`}
          >
            自转
          </button>
          <button
            type="button"
            data-atlas-3d-pose-button
            aria-pressed={posed}
            onClick={() => setPosed((value) => !value)}
            title="用骨架演示一个标准动作（后续接真实训练动作回放）"
            className={`tap border px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
              posed ? "border-accent text-accent" : "border-line text-muted hover:text-ink"
            } bg-surface/85 backdrop-blur-sm`}
          >
            动作
          </button>
          <button
            type="button"
            data-atlas-3d-reset
            onClick={reset}
            className="tap border border-line bg-surface/85 px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted backdrop-blur-sm transition-colors hover:text-ink"
          >
            复位
          </button>
          <button
            type="button"
            data-atlas-3d-fullscreen
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "退出全屏" : "全屏"}
            className="tap border border-line bg-surface/85 px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted backdrop-blur-sm transition-colors hover:text-ink"
          >
            {fullscreen ? "退出" : "全屏"}
          </button>
        </div>
      </div>

      {/* 视口：画布 + 悬停标签 + 状态 */}
      <div className="relative min-h-0 flex-1" onPointerMove={moveHoverLabel}>
        <div ref={mountRef} className="absolute inset-0" />

        {/* 悬停标签 */}
      {hovered ? (
        <div
          ref={hoverLabelRef}
          data-atlas-3d-hover={hovered.slug}
          style={{ left: hover?.x ?? 0, top: hover?.y ?? 0 }}
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-[135%] border border-line bg-surface/95 px-3 py-2 text-left shadow-[0_10px_30px_rgba(0,0,0,0.18)] backdrop-blur-sm"
        >
          <p className="text-[13px] font-black leading-none text-ink">{hovered.nameZh}</p>
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
            {hovered.nameEn}
          </p>
          <p className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-accent">
            点击选中 →
          </p>
        </div>
      ) : null}

      {/* 加载 / 错误 / 不支持 */}
      {phase === "idle" || phase === "loading" ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-4">
          <div className="flex items-end gap-1" aria-hidden="true">
            {[18, 30, 42, 30, 18].map((height, index) => (
              <span
                key={index}
                className="w-1.5 animate-pulse bg-accent/70"
                style={{ height, animationDelay: `${index * 120}ms` }}
              />
            ))}
          </div>
          <div className="w-[min(260px,70%)]">
            <div className="h-px w-full bg-line">
              <div
                className="h-px bg-accent transition-[width] duration-300"
                style={{ width: `${Math.max(6, Math.round(progress.ratio * 100))}%` }}
              />
            </div>
            <p
              data-atlas-3d-progress
              className="mt-2 text-center font-mono text-[10px] uppercase tracking-[0.12em] text-muted"
            >
              {phase === "idle"
                ? "准备三维模型"
                : progress.total > 0
                  ? `${Math.round(progress.ratio * 100)}% · ${(progress.loaded / 1024 / 1024).toFixed(1)} / ${(
                      progress.total /
                      1024 /
                      1024
                    ).toFixed(1)} MB`
                  : `${(progress.loaded / 1024 / 1024).toFixed(1)} MB`}
            </p>
          </div>
        </div>
      ) : null}

      {phase === "unsupported" ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6 text-center">
          <div className="max-w-sm">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">No WebGL</p>
            <p className="mt-2 text-[14px] leading-relaxed text-ink">
              这个浏览器没有可用的 WebGL。三维解剖台先停在这里，
              下方的三视图仍然可以查位置。
            </p>
          </div>
        </div>
      ) : null}

      {phase === "error" ? (
        <div
          data-atlas-3d-error={failure}
          className="absolute inset-0 z-10 flex items-center justify-center p-6 text-center"
        >
          <div className="max-w-sm">
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
              Load failed
            </p>
            <p className="mt-2 text-[14px] leading-relaxed text-ink">
              三维模型没加载出来。可能是网络或显卡驱动的问题；
              下方的三视图仍然可以查位置。
            </p>
          </div>
        </div>
      ) : null}

      {/* 底部状态 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-2 p-3">
        <p
          data-atlas-3d-status={phase}
          role="status"
          className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted"
        >
          {phaseLabel}
        </p>
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
          {modelInfo
            ? `${modelInfo.nodes} 块肌肉 · ${modelInfo.triangles.toLocaleString("en-US")} 三角面`
            : "Z-Anatomy · CC BY-SA 4.0"}
        </p>
      </div>

      {selectedSlug || highlightKey ? (
        <button
          type="button"
          data-atlas-3d-clear
          onClick={() => select(null)}
          className="tap absolute bottom-11 left-3 z-20 border border-line bg-surface/85 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-muted backdrop-blur-sm transition-colors hover:text-accent"
        >
          清除选中 · Esc
        </button>
      ) : null}
      </div>
    </div>
  );
}
