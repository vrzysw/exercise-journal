"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import { createWorkout, listExercises } from "@/data/repositories";
import { MOVEMENT_PATTERN_LABELS, type Exercise, type MovementPattern } from "@/domain";
import { EmptyState, Field, SectionTitle, inputClass, todayIso } from "./Parts";

interface DraftSet {
  exerciseId: string;
  reps: string;
  weightKg: string;
  rpe: string;
}

const blankSet = (exerciseId: string): DraftSet => ({
  exerciseId,
  reps: "8",
  weightKg: "20",
  rpe: "",
});

/**
 * 训练录入表单。
 *
 * 三个刻意的设计：
 *   1. 一行一组（不是"先选动作再开弹窗"）：健身房里是边做边记，眼动越少越好；
 *   2. 「复制上一组」放在组列表下面：绝大多数情况下第 N 组和第 N-1 组一样，
 *      复制比重新填三次快得多；
 *   3. 重量允许填 0 —— 自重动作（引体、俯卧撑）没有外部重量，
 *      逼用户填 1 kg 会污染容量统计，不如就记 0 并在详情页显示"自重"。
 */
export function NewWorkoutForm() {
  const router = useRouter();
  const [exercises, setExercises] = useState<readonly Exercise[]>([]);
  const [date, setDate] = useState(todayIso());
  const [sessionName, setSessionName] = useState("");
  const [durationMin, setDurationMin] = useState("60");
  const [note, setNote] = useState("");
  const [sets, setSets] = useState<DraftSet[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void listExercises().then((list) => {
      if (!alive) return;
      setExercises(list);
      // 默认给一行，避免"打开就是空表单"
      if (list.length > 0) setSets([blankSet(list[0].id)]);
    });
    return () => {
      alive = false;
    };
  }, []);

  /** 按运动模式分组，下拉里更好找 */
  const grouped = useMemo(() => {
    const order: MovementPattern[] = ["push", "pull", "squat", "hinge", "carry", "rotate"];
    return order
      .map((pattern) => ({
        pattern,
        label: MOVEMENT_PATTERN_LABELS[pattern],
        items: exercises.filter((e) => e.pattern === pattern),
      }))
      .filter((g) => g.items.length > 0);
  }, [exercises]);

  const volume = useMemo(
    () =>
      sets.reduce((sum, s) => {
        const reps = Number(s.reps);
        const weight = Number(s.weightKg);
        if (!Number.isFinite(reps) || !Number.isFinite(weight)) return sum;
        return sum + reps * weight;
      }, 0),
    [sets],
  );

  function updateSet(index: number, patch: Partial<DraftSet>) {
    setSets((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function addSet() {
    setSets((prev) => {
      const last = prev[prev.length - 1];
      return [...prev, last ? { ...last } : blankSet(exercises[0]?.id ?? "")];
    });
  }

  function removeSet(index: number) {
    setSets((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!sessionName.trim()) {
      setError("训练主题不能为空——写「下肢 · 蹲」这种就够，不必写完整计划。");
      return;
    }
    if (sets.length === 0) {
      setError("至少要有一组。");
      return;
    }
    for (const [i, s] of sets.entries()) {
      const reps = Number(s.reps);
      const weight = Number(s.weightKg);
      if (!s.exerciseId) return setError(`第 ${i + 1} 组没选动作。`);
      if (!Number.isFinite(reps) || reps <= 0) return setError(`第 ${i + 1} 组的次数要是正数。`);
      if (!Number.isFinite(weight) || weight < 0) {
        return setError(`第 ${i + 1} 组的重量不能是负数（自重填 0）。`);
      }
      if (s.rpe !== "" && (!Number.isFinite(Number(s.rpe)) || Number(s.rpe) < 1 || Number(s.rpe) > 10)) {
        return setError(`第 ${i + 1} 组的 RPE 要在 1–10 之间。`);
      }
    }

    setBusy(true);
    try {
      const log = await createWorkout({
        date,
        sessionName,
        durationMin: Number(durationMin) || 0,
        note: note || null,
        sets: sets.map((s) => ({
          exerciseId: s.exerciseId,
          reps: Number(s.reps),
          weightKg: Number(s.weightKg),
          ...(s.rpe === "" ? {} : { rpe: Number(s.rpe) }),
        })),
      });
      router.push(ROUTES.workoutLog(log.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
      setBusy(false);
    }
  }

  if (exercises.length === 0) {
    return <p className="py-8 text-center text-[12px] text-muted/60">加载动作库…</p>;
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="日期 Date">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClass}
            required
          />
        </Field>
        <Field label="训练主题 Session">
          <input
            type="text"
            value={sessionName}
            onChange={(e) => setSessionName(e.target.value)}
            placeholder="下肢 · 蹲"
            className={inputClass}
          />
        </Field>
        <Field label="时长 Duration (min)">
          <input
            type="number"
            min={0}
            value={durationMin}
            onChange={(e) => setDurationMin(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="总容量 Volume" hint="次数 × 重量，自动算，不用填">
          <input
            type="text"
            value={`${Math.round(volume)} kg`}
            readOnly
            tabIndex={-1}
            className={`${inputClass} text-muted`}
          />
        </Field>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle index="01" label="组次" en="Sets" aside={`${sets.length} 组`} />

        <ul className="flex flex-col gap-2">
          {sets.map((set, index) => (
            <li
              key={index}
              className="grid grid-cols-[auto_1fr] items-end gap-2 border border-line bg-surface/30 px-3 py-2.5 sm:grid-cols-[auto_1fr_5rem_5.5rem_4.5rem_auto]"
            >
              <span className="hidden font-mono text-[11px] text-muted/50 sm:block sm:pb-2.5">
                {index + 1}
              </span>

              <label className="col-span-2 flex flex-col gap-1 sm:col-span-1 sm:col-start-2">
                <span className="flex items-baseline gap-2 text-[10px] text-muted/70">
                  <span className="font-mono text-muted/40 sm:hidden">#{index + 1}</span>
                  动作 Exercise
                </span>
                <select
                  value={set.exerciseId}
                  onChange={(e) => updateSet(index, { exerciseId: e.target.value })}
                  className={inputClass}
                >
                  {grouped.map((group) => (
                    <optgroup key={group.pattern} label={group.label}>
                      {group.items.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.nameZh}（{ex.nameEn}）
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-muted/70">次数</span>
                <input
                  type="number"
                  min={1}
                  value={set.reps}
                  onChange={(e) => updateSet(index, { reps: e.target.value })}
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-muted/70">重量 kg</span>
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={set.weightKg}
                  onChange={(e) => updateSet(index, { weightKg: e.target.value })}
                  className={inputClass}
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-muted/70">RPE</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  step="0.5"
                  value={set.rpe}
                  onChange={(e) => updateSet(index, { rpe: e.target.value })}
                  placeholder="—"
                  className={inputClass}
                />
              </label>

              <button
                type="button"
                onClick={() => removeSet(index)}
                aria-label={`删除第 ${index + 1} 组`}
                className="col-span-2 justify-self-end border border-line px-2 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent sm:col-span-1 sm:self-end"
              >
                删
              </button>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addSet}
            className="border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
          >
            + 复制上一组
          </button>
          <button
            type="button"
            onClick={() => setSets((prev) => [...prev, blankSet(exercises[0].id)])}
            className="border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-line-strong hover:text-ink"
          >
            + 空一行
          </button>
          <span className="text-[10px] text-muted/50">
            自重动作（引体、俯卧撑）重量填 0，详情页会显示「自重」，不会被算进容量。
          </span>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <SectionTitle index="02" label="备注" en="Note" />
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder="例如：第三组开始膝盖内扣，下次降 2.5 kg 先把动作站稳。"
          className={`${inputClass} resize-y leading-relaxed`}
        />
        <p className="text-[10px] text-muted/60">
          备注值得写「当时为什么这么练」，不是写「练了什么」——后者看组次表就有。
        </p>
      </section>

      {error && (
        <p role="alert" className="border border-accent/50 border-l-2 bg-accent/[0.08] px-4 py-2.5 text-[12px] text-accent">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <button
          type="submit"
          disabled={busy}
          className="border border-accent bg-accent px-4 py-2 text-[12px] font-bold text-[rgb(var(--accent-ink))] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "保存中…" : "保存这次训练"}
        </button>
        <span className="text-[10px] text-muted/60">
          存在浏览器本地（localStorage），不联网、不上传。换浏览器或清缓存会丢。
        </span>
      </div>

      {sets.length === 0 && <EmptyState title="还没有任何一组" hint="点上面的「+ 空一行」开始。" />}
    </form>
  );
}
