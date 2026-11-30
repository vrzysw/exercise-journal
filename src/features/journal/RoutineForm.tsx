"use client";

import { useEffect, useMemo, useState } from "react";
import { readAfterMode } from "./read-after-mode";
import { useRouter } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import {
  createRoutine,
  getRoutineById,
  listExercises,
  updateRoutine,
} from "@/data/repositories";
import { MOVEMENT_PATTERN_LABELS, type Exercise, type MovementPattern } from "@/domain";
import { EmptyState, Field, SectionTitle, inputClass } from "./Parts";

interface DraftItem {
  exerciseId: string;
  targetSets: string;
  targetReps: string;
  note: string;
}

const blankItem = (exerciseId: string): DraftItem => ({
  exerciseId,
  targetSets: "3",
  targetReps: "8",
  note: "",
});

/**
 * 计划编辑器（新建 / 修改共用）。
 *
 * 三个刻意的选择：
 *   1. **不收重量**：计划写的是「练什么、几组、几次」，重量取决于当天状态与器械，
 *      预先写死等于逼用户在开练前先做一次决策；
 *   2. **一个动作一行**：同一个动作要练几组写在 `targetSets` 里，不许重复出现
 *      （数据层会拦），否则"摊平成组次"的顺序就得靠猜；
 *   3. **行序就是练的顺序**：不排序、不按肌群重排——用户心里那个顺序才是真的。
 */
export function RoutineForm({ mode, id }: { mode: "create" | "edit"; id?: string }) {
  const router = useRouter();
  const [exercises, setExercises] = useState<readonly Exercise[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<DraftItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(mode === "edit");
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let alive = true;
    void listExercises().then((list) => {
      if (alive) setExercises(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (mode !== "edit" || !id) return;
    let alive = true;
    void readAfterMode(() => getRoutineById(id)).then((routine) => {
      if (!alive) return;
      if (!routine) {
        setMissing(true);
        setLoading(false);
        return;
      }
      setName(routine.name);
      setNote(routine.note ?? "");
      setItems(
        routine.items.map((item) => ({
          exerciseId: item.exerciseId,
          targetSets: String(item.targetSets),
          targetReps: String(item.targetReps),
          note: item.note ?? "",
        })),
      );
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [mode, id]);

  // 新建时给一行空的，省得用户先点「+ 加一个动作」
  useEffect(() => {
    if (mode !== "create" || items.length > 0 || exercises.length === 0) return;
    setItems([blankItem(exercises[0].id)]);
  }, [mode, exercises, items.length]);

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

  const totalSets = useMemo(
    () =>
      items.reduce((sum, item) => {
        const n = Number(item.targetSets);
        return sum + (Number.isFinite(n) && n > 0 ? n : 0);
      }, 0),
    [items],
  );

  function updateItem(index: number, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addItem() {
    setItems((prev) => [...prev, blankItem(exercises[0]?.id ?? "")]);
  }

  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("计划得有个名字，比如「周一 · 上肢推」。");
      return;
    }
    if (items.length === 0) {
      setError("至少要有一个动作。");
      return;
    }

    setBusy(true);
    const input = {
      name,
      note: note || null,
      items: items.map((item) => ({
        exerciseId: item.exerciseId,
        targetSets: Number(item.targetSets),
        targetReps: Number(item.targetReps),
        note: item.note || null,
      })),
    };

    try {
      if (mode === "edit" && id) {
        const saved = await updateRoutine(id, input);
        if (!saved) {
          setError("这份计划已经不在了（可能在别的标签页被删掉）。");
          setBusy(false);
          return;
        }
        router.push(ROUTES.journalRoutines);
        return;
      }
      await createRoutine(input);
      router.push(ROUTES.journalRoutines);
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
      setBusy(false);
    }
  }

  if (mode === "edit" && missing) {
    return (
      <EmptyState
        title="这份计划不存在"
        hint="可能已经被删除，或者链接里的 id 不对。localStorage 按浏览器存——换浏览器就看不到。"
      />
    );
  }

  if (loading || exercises.length === 0) {
    return (
      <p className="py-8 text-center text-[12px] text-muted">
        {mode === "edit" ? "读取这份计划…" : "加载动作库…"}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="计划名 Routine name" hint="例如「周一 · 上肢推」">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="周一 · 上肢推"
            className={inputClass}
          />
        </Field>
        <Field label="备注 Note（可选）" hint="只给自己看的一句话">
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="8 周，每周两次"
            className={inputClass}
          />
        </Field>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle
          index="01"
          label="动作与目标"
          en="Items"
          aside={`${items.length} 个动作 · 共 ${totalSets} 组`}
        />

        <ol className="flex flex-col gap-3">
          {items.map((item, index) => (
            <li key={`${item.exerciseId}-${index}`} className="border border-line bg-surface px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] tracking-[0.16em] text-muted">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <button
                  type="button"
                  onClick={() => removeItem(index)}
                  aria-label={`移除第 ${index + 1} 个动作`}
                  className="border border-line px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
                >
                  移除
                </button>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="动作 Exercise">
                  <select
                    value={item.exerciseId}
                    onChange={(event) => updateItem(index, { exerciseId: event.target.value })}
                    className={inputClass}
                  >
                    {grouped.map((group) => (
                      <optgroup key={group.pattern} label={group.label}>
                        {group.items.map((exercise) => (
                          <option key={exercise.id} value={exercise.id}>
                            {exercise.nameZh}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </Field>
                <Field label="目标组数 Sets">
                  <input
                    inputMode="numeric"
                    value={item.targetSets}
                    onChange={(event) => updateItem(index, { targetSets: event.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="每组次数 Reps">
                  <input
                    inputMode="numeric"
                    value={item.targetReps}
                    onChange={(event) => updateItem(index, { targetReps: event.target.value })}
                    className={inputClass}
                  />
                </Field>
                <Field label="这一行备注（可选）">
                  <input
                    value={item.note}
                    onChange={(event) => updateItem(index, { note: event.target.value })}
                    placeholder="最后两组递减"
                    className={inputClass}
                  />
                </Field>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={addItem}
            className="border border-line px-3 py-1.5 text-[12px] text-muted transition-colors hover:border-accent/60 hover:text-accent"
          >
            + 加一个动作
          </button>
          <p className="text-[11px] text-muted">
            一个动作只写一行，要练几组填在「目标组数」里——开练时会自动摊成一行一组。
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={busy}
          className="border border-accent bg-accent px-4 py-2 text-[13px] font-bold text-[rgb(var(--accent-ink))] transition-opacity disabled:opacity-60"
        >
          {busy ? "保存中…" : mode === "edit" ? "保存修改" : "存下这份计划"}
        </button>
        <button
          type="button"
          onClick={() => router.push(ROUTES.journalRoutines)}
          className="text-[12px] text-muted hover:text-accent"
        >
          取消
        </button>
        {error && <span className="text-[11px] text-accent">{error}</span>}
      </div>
    </form>
  );
}
