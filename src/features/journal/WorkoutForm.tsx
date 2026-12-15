"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import {
  createWorkout,
  getRoutineById,
  getWorkoutById,
  listExercises,
  routineToSetDrafts,
  updateRoutine,
  updateWorkout,
} from "@/data/repositories";
import {
  MOVEMENT_PATTERN_LABELS,
  findLastSet,
  isDemoId,
  suggestNextWeight,
  type Exercise,
  type MovementPattern,
  type Routine,
  type RoutineItem,
} from "@/domain";
import { trackWorkoutLogged } from "@/lib/analytics";
import { useWorkouts } from "./useJournal";
import { EmptyState, Field, SectionTitle, inputClass, todayIso } from "./Parts";
import { RestTimer, type RestTimerHandle } from "./RestTimer";
import { readAfterMode } from "./read-after-mode";
import {
  MAX_TARGET_REPS,
  MAX_TARGET_SETS,
  MIN_TARGET_REPS,
  MIN_TARGET_SETS,
  clampTargetReps,
  clampTargetSets,
  countExerciseRows,
  resizeExerciseRows,
} from "./routine-plan";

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
 * 训练录入 / 修改表单（同一个组件，两种模式）。
 *
 * 为什么新建和修改共用一个组件，而不是抄一份改改：
 * 两边的校验、组次交互、容量计算完全一样，只有"保存时调哪个仓储"不同。
 * 抄两份的话，将来改一条校验（比如允许 RPE 11）必然只改到其中一份。
 *
 * 三个刻意的设计（沿用新建时的）：
 *   1. 一行一组（不是"先选动作再开弹窗"）：健身房里是边做边记，眼动越少越好；
 *   2. 「复制上一组」放在组列表下面：绝大多数情况下第 N 组和第 N-1 组一样，
 *      复制比重新填三次快得多；
 *   3. 重量允许填 0 —— 自重动作（引体、俯卧撑）没有外部重量，
 *      逼用户填 1 kg 会污染容量统计，不如就记 0 并在详情页显示"自重"。
 *
 * 修改模式不做"逐组 diff"：整组列表整体提交。理由是组次本来就是一个整体
 * （删掉第 2 组之后，第 3 组就变成第 2 组），逐条 diff 的中间态没有意义。
 */
export function WorkoutForm({
  mode,
  id,
  routineId,
  copyFrom,
}: {
  mode: "create" | "edit";
  id?: string;
  /** 从计划开练：带上计划 id，表单按它的目标组次预填 */
  routineId?: string;
  /** 按上次再练一次：带上旧记录 id，组次/重量/RPE 原样带过来，日期用今天 */
  copyFrom?: string;
}) {
  const router = useRouter();
  const [exercises, setExercises] = useState<readonly Exercise[]>([]);
  const { items: recentWorkouts } = useWorkouts();
  const [date, setDate] = useState(todayIso());
  const [sessionName, setSessionName] = useState("");
  const [durationMin, setDurationMin] = useState("60");
  const [note, setNote] = useState("");
  const [sets, setSets] = useState<DraftSet[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(mode === "edit");
  const [missing, setMissing] = useState(false);
  const [routineName, setRoutineName] = useState<string | null>(null);
  const [routineMissing, setRoutineMissing] = useState(false);
  /** 复制上次训练时的提示（从哪天的哪条带的） */
  const [copyNote, setCopyNote] = useState<string | null>(null);
  /**
   * 从计划开练时，计划本身也留着：一是「计划目标」区块要显示，二是「存回计划」
   * 需要 id / name / note 才写回去（只改 items）。
   */
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [planItems, setPlanItems] = useState<RoutineItem[]>([]);
  const [planSaving, setPlanSaving] = useState(false);

  /** #18：每个动作给一个「上次达标 → 加一档」的保守建议（只提示，不自动填） */
  const progressionSuggestions = useMemo(() => {
    const LOWER = new Set<Exercise["pattern"]>(["squat", "hinge", "carry"]);
    const map = new Map<string, { weightKg: number; reason: string }>();
    for (const exercise of exercises) {
      const last = findLastSet(recentWorkouts, exercise.id);
      const suggestion = suggestNextWeight(last, { lowerBody: LOWER.has(exercise.pattern) });
      if (suggestion.weightKg != null) {
        map.set(exercise.id, { weightKg: suggestion.weightKg, reason: suggestion.reason });
      }
    }
    return map;
  }, [exercises, recentWorkouts]);
  const [planSaved, setPlanSaved] = useState<string | null>(null);
  /** 每组行上的「✓ 休息」通过它启动计时；计时状态全在 RestTimer 内部。 */
  const restTimer = useRef<RestTimerHandle | null>(null);

  useEffect(() => {
    let alive = true;
    void listExercises().then((list) => {
      if (alive) setExercises(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  /**
   * 从计划开练：把目标组次摊平成一行一组的草稿。
   *
   * 重量故意留空——计划里没有重量（见 `RoutineItem` 注释），
   * 这里替用户猜一个数字，等于把"猜的"写进统计。
   */
  useEffect(() => {
    if (mode !== "create" || !routineId) return;
    let alive = true;
    void readAfterMode(() => getRoutineById(routineId)).then((routine) => {
      if (!alive) return;
      if (!routine) {
        setRoutineMissing(true);
        return;
      }
      setRoutineName(routine.name);
      setRoutine(routine);
      setPlanItems(routine.items.map((item) => ({ ...item })));
      setSessionName((prev) => prev || routine.name);
      const drafts = routineToSetDrafts(routine).map((d) => ({
        exerciseId: d.exerciseId,
        reps: String(d.reps),
        weightKg: "",
        rpe: "",
      }));
      if (drafts.length > 0) setSets(drafts);
    });
    return () => {
      alive = false;
    };
  }, [mode, routineId]);

  // 修改模式：把已有记录灌进表单。依赖里带 id，换记录时重新灌。
  useEffect(() => {
    if (mode !== "edit" || !id) return;
    let alive = true;
    void readAfterMode(() => getWorkoutById(id)).then((log) => {
      if (!alive) return;
      if (!log) {
        setMissing(true);
        setLoading(false);
        return;
      }
      setDate(log.date);
      setSessionName(log.sessionName);
      setDurationMin(String(log.durationMin));
      setNote(log.note ?? "");
      setSets(
        log.sets.map((s) => ({
          exerciseId: s.exerciseId,
          reps: String(s.reps),
          weightKg: String(s.weightKg),
          rpe: typeof s.rpe === "number" ? String(s.rpe) : "",
        })),
      );
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [mode, id]);

  // 新建模式：动作库一到就给一行，避免"打开就是空表单"
  useEffect(() => {
    if (mode !== "create" || sets.length > 0 || exercises.length === 0) return;
    setSets([blankSet(exercises[0].id)]);
  }, [mode, exercises, sets.length]);

  // 复制上次（M9-2）：组次/重量/RPE 原样带过来，日期归今天；计划信息不跟过来
  useEffect(() => {
    if (mode !== "create" || !copyFrom) return;
    let alive = true;
    void readAfterMode(() => getWorkoutById(copyFrom)).then((log) => {
      if (!alive || !log) return;
      setSessionName((prev) => prev || log.sessionName);
      setDurationMin(String(log.durationMin ?? 60));
      setNote(log.note ?? "");
      setCopyNote(
        `已从 ${log.date} 的「${log.sessionName}」带过来 ${log.sets.length} 组，日期改成今天。`,
      );
      setSets(
        log.sets.map((s) => ({
          exerciseId: s.exerciseId,
          reps: String(s.reps),
          weightKg: String(s.weightKg),
          rpe: typeof s.rpe === "number" ? String(s.rpe) : "",
        })),
      );
    });
    return () => {
      alive = false;
    };
  }, [mode, copyFrom]);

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

  /**
   * 改计划目标（组数 / 每组次数）。
   *
   * 两件事一次做：计划目标自己更新，下面同动作的组次行跟着重塑（见 `resizeExerciseRows`）。
   * **计划本身一个字都不动**——要不要写回去，由用户按「把改动存回计划」显式决定。
   */
  function changePlanTarget(
    exerciseId: string,
    patch: Partial<Pick<RoutineItem, "targetSets" | "targetReps">>,
  ) {
    const next = planItems.map((item) =>
      item.exerciseId === exerciseId ? { ...item, ...patch } : item,
    );
    setPlanItems(next);
    setPlanSaved(null);

    const target = next.find((item) => item.exerciseId === exerciseId);
    if (!target) return;
    setSets((prev) =>
      resizeExerciseRows(prev, exerciseId, target.targetSets, target.targetReps),
    );
  }

  async function savePlanBack() {
    if (!routine) return;
    setPlanSaving(true);
    setError(null);
    try {
      const saved = await updateRoutine(routine.id, {
        name: routine.name,
        note: routine.note,
        items: planItems,
      });
      if (!saved) {
        // 别的标签页刚把计划删了：这次训练照常保存，但不假装计划更新成功
        setError("这份计划已经不在了（可能在别的标签页被删掉）。这次的记录不受影响，照常保存即可。");
        return;
      }
      setRoutine(saved);
      setPlanItems(saved.items.map((item) => ({ ...item })));
      setPlanSaved("已存回计划");
    } catch (err) {
      setError(err instanceof Error ? err.message : "存回计划失败");
    } finally {
      setPlanSaving(false);
    }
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
      if (s.weightKg.trim() === "") {
        return setError(`第 ${i + 1} 组还没填重量——自重动作填 0，别留空。`);
      }
      if (!Number.isFinite(weight) || weight < 0) {
        return setError(`第 ${i + 1} 组的重量不能是负数（自重填 0）。`);
      }
      if (s.rpe !== "" && (!Number.isFinite(Number(s.rpe)) || Number(s.rpe) < 1 || Number(s.rpe) > 10)) {
        return setError(`第 ${i + 1} 组的 RPE 要在 1–10 之间。`);
      }
    }

    setBusy(true);
    const input = {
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
    };

    try {
      if (mode === "edit" && id) {
        const saved = await updateWorkout(id, input);
        if (!saved) {
          // 只可能发生在别的标签页刚把它删了；这种时候别假装保存成功
          setError("这条记录已经不在了（可能在别的标签页被删掉）。要留档就换「记一笔」重新记一次。");
          setBusy(false);
          return;
        }
        router.push(ROUTES.workoutLog(saved.id));
        return;
      }
      const created = await createWorkout(input);
      // 匿名统计：只带「含这条在内一共记了几条真实记录」（示例数据不算），不带任何训练内容。
      const realCount = recentWorkouts.filter((w) => !isDemoId(w.id)).length;
      trackWorkoutLogged(realCount + 1);
      router.push(ROUTES.workoutLog(created.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
      setBusy(false);
    }
  }

  if (mode === "edit" && missing) {
    return (
      <EmptyState
        title="这条记录不存在"
        hint="可能已经被删除，或者链接里的 id 不对。localStorage 按浏览器存——换浏览器就看不到。"
      />
    );
  }

  if (loading || exercises.length === 0) {
    return (
      <p className="py-8 text-center text-[12px] text-muted">
        {mode === "edit" ? "读取这条记录…" : "加载动作库…"}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {copyNote && (
        <div
          className="border border-accent/40 border-l-2 bg-accent/[0.06] px-4 py-3"
          data-copy-note
        >
          <p className="text-[12px] text-ink">{copyNote}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            组次和重量先按上次填好，按今天实际改了再保存。
          </p>
        </div>
      )}
      {routineName && (
        <div className="border border-accent/40 border-l-2 bg-accent/[0.06] px-4 py-3">
          <p className="text-[12px] text-ink">
            从计划「{routineName}」开练：目标组次已经摊成下面一行一组，**重量留给你当场填**。
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            保存后这条记录属于今天这一次；计划本身不会被改——一次状态差的训练不该反写模板。
          </p>
        </div>
      )}
      {routineMissing && (
        <div className="border border-line border-l-2 border-l-accent px-4 py-3">
          <p className="text-[12px] text-ink">这份计划不在了</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            可能刚被删掉，或者链接里的 id 不对。下面就是普通录入表单，照常记这一次即可。
          </p>
        </div>
      )}
      {planItems.length > 0 && (
        <section className="flex flex-col gap-3 border border-line px-4 py-3" data-plan-editor>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="flex items-baseline gap-2 text-[13px] font-bold text-ink">
              计划目标
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                Targets
              </span>
            </h2>
            <p className="text-[10px] text-muted">
              改这里只影响这一次：下面的组次行会跟着增减，计划本身不动。
            </p>
          </div>

          <ul className="flex flex-col gap-2">
            {planItems.map((item) => {
              const name =
                exercises.find((e) => e.id === item.exerciseId)?.nameZh ?? item.exerciseId;
              const rows = countExerciseRows(sets, item.exerciseId);
              return (
                <li
                  key={item.exerciseId}
                  data-plan-row={item.exerciseId}
                  className="flex flex-col gap-2 border border-line/60 px-2.5 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3"
                >
                  <span className="text-[12px] text-ink sm:min-w-[6rem] sm:flex-1">{name}</span>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-plan-dec
                      aria-label={`减一组 ${name}`}
                      onClick={() =>
                        changePlanTarget(item.exerciseId, {
                          targetSets: clampTargetSets(item.targetSets - 1),
                        })
                      }
                      disabled={item.targetSets <= MIN_TARGET_SETS}
                      className="h-7 w-7 border border-line text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-40"
                    >
                      −
                    </button>
                    <span
                      data-plan-sets
                      className="w-8 text-center font-mono text-[12px] text-ink"
                    >
                      {item.targetSets}
                    </span>
                    <button
                      type="button"
                      data-plan-inc
                      aria-label={`加一组 ${name}`}
                      onClick={() =>
                        changePlanTarget(item.exerciseId, {
                          targetSets: clampTargetSets(item.targetSets + 1),
                        })
                      }
                      disabled={item.targetSets >= MAX_TARGET_SETS}
                      className="h-7 w-7 border border-line text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-40"
                    >
                      +
                    </button>
                    <span className="text-[10px] text-muted">组</span>
                    </div>

                    <label className="flex items-center gap-1 text-[10px] text-muted">
                      每组
                      <input
                        type="number"
                        min={MIN_TARGET_REPS}
                        max={MAX_TARGET_REPS}
                        value={item.targetReps}
                        data-plan-reps
                        aria-label={`目标次数 ${name}`}
                        onChange={(e) =>
                          changePlanTarget(item.exerciseId, {
                            targetReps: clampTargetReps(Number(e.target.value)),
                          })
                        }
                        className="w-16 border border-line bg-transparent px-2 py-1 text-center font-mono text-[12px] text-ink"
                      />
                      次
                    </label>

                    <span className="font-mono text-[10px] text-muted" data-plan-rows>
                      下面 {rows} 行
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-plan-save
              onClick={() => void savePlanBack()}
              disabled={planSaving}
              className="border border-line px-3 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent disabled:opacity-50"
            >
              {planSaving ? "存回中…" : "把改动存回计划"}
            </button>
            {planSaved && (
              <span data-plan-saved className="text-[10px] text-accent">
                {planSaved}
              </span>
            )}
            <span className="text-[10px] text-muted">
              不按这个按钮，计划就还是原来那份。
            </span>
          </div>
        </section>
      )}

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
              data-set-row
              className="grid grid-cols-[auto_1fr] items-end gap-2 border border-line bg-surface/30 px-3 py-2.5 sm:grid-cols-[auto_1fr_5rem_5.5rem_4.5rem_auto_auto]"
            >
              <span className="hidden font-mono text-[11px] text-muted sm:block sm:pb-2.5">
                {index + 1}
              </span>

              <label className="col-span-2 flex flex-col gap-1 sm:col-span-1 sm:col-start-2">
                <span className="flex items-baseline gap-2 text-[10px] text-muted">
                  <span className="font-mono text-muted sm:hidden">#{index + 1}</span>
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
                <span className="text-[10px] text-muted">次数</span>
                <input
                  type="number"
                  min={1}
                  value={set.reps}
                  onChange={(e) => updateSet(index, { reps: e.target.value })}
                  className={inputClass}
                />
              </label>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] text-muted" htmlFor={`set-weight-${index}`}>
                  重量 kg
                </label>
                <input
                  id={`set-weight-${index}`}
                  type="number"
                  min={0}
                  step="0.5"
                  value={set.weightKg}
                  onChange={(e) => updateSet(index, { weightKg: e.target.value })}
                  className={inputClass}
                />
                {set.weightKg === "" && progressionSuggestions.get(set.exerciseId) ? (
                  <button
                    type="button"
                    data-progress-suggest={set.exerciseId}
                    title={progressionSuggestions.get(set.exerciseId)?.reason}
                    onClick={() =>
                      updateSet(index, {
                        weightKg: String(progressionSuggestions.get(set.exerciseId)?.weightKg ?? ""),
                      })
                    }
                    className="text-left text-[10px] leading-tight text-accent underline-offset-2 hover:underline"
                  >
                    建议 {progressionSuggestions.get(set.exerciseId)?.weightKg} kg · 点一下填入
                  </button>
                ) : null}
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-muted">RPE</span>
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

              <div className="col-span-2 flex justify-end gap-2 sm:col-span-1 sm:self-end">
                <button
                  type="button"
                  onClick={() => restTimer.current?.start()}
                  data-rest-start
                  aria-label={`第 ${index + 1} 组完成，开始组间休息`}
                  className="border border-line px-2 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
                >
                  ✓ 休息
                </button>
                <button
                  type="button"
                  onClick={() => removeSet(index)}
                  aria-label={`删除第 ${index + 1} 组`}
                  className="border border-line px-2 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
                >
                  删
                </button>
              </div>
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
          <span className="text-[10px] text-muted">
            自重动作（引体、俯卧撑）重量填 0，详情页会显示「自重」，不会被算进容量。
          </span>
        </div>
      </section>

      <RestTimer ref={restTimer} />

      <section className="flex flex-col gap-2">
        <SectionTitle index="02" label="备注" en="Note" />
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder="例如：第三组开始膝盖内扣，下次降 2.5 kg 先把动作站稳。"
          className={`${inputClass} resize-y leading-relaxed`}
        />
        <p className="text-[10px] text-muted">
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
          {busy ? "保存中…" : mode === "edit" ? "保存修改" : "保存这次训练"}
        </button>
        <span className="text-[10px] text-muted">
          存在浏览器本地（localStorage），不联网、不上传。换浏览器或清缓存会丢。
        </span>
      </div>

      {sets.length === 0 && <EmptyState title="还没有任何一组" hint="点上面的「+ 空一行」开始。" />}
    </form>
  );
}
