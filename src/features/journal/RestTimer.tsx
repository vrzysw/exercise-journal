"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  DEFAULT_REST_SECONDS,
  REST_STEP_SECONDS,
  adjustRemainingMs,
  formatRestClock,
  restDurationMs,
} from "./rest-timer";

export interface RestTimerHandle {
  /** 从任意一组「完成」按钮启动；不传秒数就用默认 90。 */
  start: (seconds?: number) => void;
}

type RestPhase = "idle" | "running" | "paused" | "done";

/** 两声短提示音；用 Web Audio 现场合成，不引音频文件。失败也不影响计时。 */
function playRestChime() {
  try {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const start = ctx.currentTime;
    [880, 1174].forEach((frequency, index) => {
      const at = start + index * 0.18;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.18, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.18);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 900);
  } catch {
    // 浏览器不给放声音（自动播放策略、无声设备）时静默退回，计时本身不受影响。
  }
}

/**
 * 组间休息计时器。
 *
 * 只活在内存里：刷新/离开页面就没了，不写 localStorage——这是训练页的临时工具，
 * 不是要留档的数据。用「结束时刻」而不是「每次 −1 秒」来算剩余，
 * 因为这个标签页被切到后台时 setInterval 会被节流，按减法则会越走越慢。
 */
export function RestTimer({
  ref,
  seconds = DEFAULT_REST_SECONDS,
}: {
  ref?: React.Ref<RestTimerHandle>;
  seconds?: number;
}) {
  const [phase, setPhase] = useState<RestPhase>("idle");
  const [durationMs, setDurationMs] = useState(() => restDurationMs(seconds));
  const [remainingMs, setRemainingMs] = useState(() => restDurationMs(seconds));
  const [announcement, setAnnouncement] = useState("");
  const endAtRef = useRef<number | null>(null);

  const start = useCallback(
    (nextSeconds?: number) => {
      const next = restDurationMs(nextSeconds ?? seconds);
      endAtRef.current = Date.now() + next;
      setDurationMs(next);
      setRemainingMs(next);
      setPhase("running");
      setAnnouncement("组间休息开始。");
    },
    [seconds],
  );

  useImperativeHandle(ref, () => ({ start }), [start]);

  useEffect(() => {
    if (phase !== "running") return;
    const timer = window.setInterval(() => {
      const endAt = endAtRef.current;
      if (endAt === null) return;
      const left = endAt - Date.now();
      if (left <= 0) {
        endAtRef.current = null;
        setRemainingMs(0);
        setPhase("done");
        setAnnouncement("休息结束，可以开始下一组了。");
        playRestChime();
      } else {
        setRemainingMs(left);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [phase]);

  const pause = () => {
    const endAt = endAtRef.current;
    if (endAt !== null) setRemainingMs(Math.max(0, endAt - Date.now()));
    endAtRef.current = null;
    setPhase("paused");
    setAnnouncement("计时已暂停。");
  };

  const resume = () => {
    endAtRef.current = Date.now() + remainingMs;
    setPhase("running");
    setAnnouncement("继续计时。");
  };

  const adjust = (deltaSeconds: number) => {
    const next = adjustRemainingMs(remainingMs, deltaSeconds);
    if (phase === "running" && endAtRef.current !== null) {
      endAtRef.current = Date.now() + next;
    }
    setRemainingMs(next);
    if (next === 0 && phase !== "idle") {
      endAtRef.current = null;
      setPhase("done");
      setAnnouncement("休息结束，可以开始下一组了。");
      playRestChime();
    }
  };

  const reset = () => {
    endAtRef.current = null;
    setPhase("idle");
    setRemainingMs(durationMs);
    setAnnouncement("");
  };

  const percent = durationMs > 0 ? Math.max(0, Math.min(100, (remainingMs / durationMs) * 100)) : 0;
  const done = phase === "done";

  return (
    <section
      data-rest-timer
      data-rest-timer-phase={phase}
      aria-label="组间休息计时"
      className={`flex flex-col gap-3 border px-4 py-3 transition-colors ${
        done
          ? "border-accent/60 bg-accent/[0.08]"
          : phase === "running"
            ? "border-accent/40 bg-accent/[0.04]"
            : "border-line bg-surface/30"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col">
          <span className="text-[10px] uppercase tracking-[0.18em] text-muted">
            组间休息 · Rest
          </span>
          <span
            className={`font-mono text-2xl ${done ? "text-accent" : "text-ink"}`}
            data-rest-timer-remaining={Math.ceil(remainingMs / 1000)}
          >
            {formatRestClock(remainingMs)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {phase === "idle" && (
            <button
              type="button"
              onClick={() => start()}
              data-rest-timer-start
              className="border border-accent/60 px-3 py-1.5 text-[11px] text-accent transition-colors hover:bg-accent/[0.08]"
            >
              开始 {durationMs / 1000} 秒
            </button>
          )}
          {phase === "running" && (
            <button
              type="button"
              onClick={pause}
              className="border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              暂停
            </button>
          )}
          {phase === "paused" && (
            <button
              type="button"
              onClick={resume}
              className="border border-accent/60 px-3 py-1.5 text-[11px] text-accent transition-colors hover:bg-accent/[0.08]"
            >
              继续
            </button>
          )}
          {phase === "done" && (
            <button
              type="button"
              onClick={() => start()}
              className="border border-accent/60 px-3 py-1.5 text-[11px] text-accent transition-colors hover:bg-accent/[0.08]"
            >
              再来 {durationMs / 1000} 秒
            </button>
          )}
          {(phase === "running" || phase === "paused" || done) && (
            <>
              <button
                type="button"
                onClick={() => adjust(-REST_STEP_SECONDS)}
                className="border border-line px-2 py-1.5 font-mono text-[11px] text-muted transition-colors hover:border-line-strong hover:text-ink"
              >
                −{REST_STEP_SECONDS} 秒
              </button>
              <button
                type="button"
                onClick={() => adjust(REST_STEP_SECONDS)}
                className="border border-line px-2 py-1.5 font-mono text-[11px] text-muted transition-colors hover:border-line-strong hover:text-ink"
              >
                +{REST_STEP_SECONDS} 秒
              </button>
              <button
                type="button"
                onClick={reset}
                className="border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
              >
                跳过
              </button>
            </>
          )}
        </div>
      </div>

      <div className="h-1 w-full bg-line/60">
        <div
          className={`h-full transition-[width] duration-200 ease-linear ${done ? "bg-accent" : "bg-accent/70"}`}
          style={{ width: `${percent}%` }}
        />
      </div>

      <p role="status" aria-live="polite" className="sr-only" data-rest-timer-status>
        {announcement}
      </p>
      <p className="text-[10px] text-muted">
        {done
          ? "休息结束。计时只在内存里，刷新页面就清空。"
          : "每组练完点「✓ 休息」开始；只有响铃，不写库。"}
      </p>
    </section>
  );
}
