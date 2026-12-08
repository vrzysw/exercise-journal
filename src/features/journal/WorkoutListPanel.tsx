"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ROUTES } from "@/lib/routes";
import { deleteWorkout, getExerciseIndex, restoreWorkout } from "@/data/repositories";
import type { Exercise, WorkoutLog } from "@/domain";
import {
  DemoBanner,
  EmptyState,
  SectionTitle,
  formatDate,
  formatVolume,
} from "./Parts";
import { isDemoId } from "@/domain";
import { QueuedChip, useQueuedMap } from "./QueuedNotice";
import { usePagedWorkouts, JOURNAL_PAGE_SIZE } from "./useJournal";
import { UndoBanner } from "./UndoBanner";
import { useUndoWindow } from "./use-undo";

/**
 * 训练列表。
 *
 * 删除用两次点击（第一次变红问确认），不做 window.confirm：
 * 原生弹窗在移动端会挡住整页，而且样式无法统一——
 * 但"误删一条训练"是真的会让人恼火，所以必须有一次显式确认。
 *
 * 确认之后还有 10 秒撤销窗口：列表上的删除是手滑重灾区，
 * 而这两步（确认 + 撤销）成本都很低，比"删了重记一遍"便宜得多。
 */
export function WorkoutListPanel() {
  const { items, loading, loadingMore, hasMore, reload, loadMore } = usePagedWorkouts();
  const queued = useQueuedMap();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [snapshot, setSnapshot] = useState<WorkoutLog | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [exerciseIndex, setExerciseIndex] = useState<ReadonlyMap<string, Exercise> | null>(null);
  const undo = useUndoWindow();

  /*
   * M6-7：给读屏用户一句「又加载了 N 条」。
   * 列表变长对看得见的人是自然的；对读屏用户来说，页面上凭空多了 50 行，
   * 不主动说一声，他们只会以为「刚才点到别的东西了」。
   */
  const [announcement, setAnnouncement] = useState("");
  const previousCount = useRef(items.length);
  useEffect(() => {
    const previous = previousCount.current;
    previousCount.current = items.length;
    if (items.length > previous) {
      setAnnouncement(`又加载了 ${items.length - previous} 条，现在显示 ${items.length} 条。`);
    }
  }, [items.length]);

  // 动作 id → 名字的索引，挂载时取一次即可（mock 不变，将来接后端再谈缓存失效）
  useEffect(() => {
    let alive = true;
    void getExerciseIndex().then((index) => {
      if (alive) setExerciseIndex(index);
    });
    return () => {
      alive = false;
    };
  }, []);

  const totals = useMemo(
    () =>
      items.map((log) => ({
        id: log.id,
        setCount: log.sets.length,
        exerciseCount: new Set(log.sets.map((s) => s.exerciseId)).size,
        volume: Math.round(log.sets.reduce((s, x) => s + x.reps * x.weightKg, 0)),
      })),
    [items],
  );

  async function handleDelete(id: string) {
    const target = items.find((w) => w.id === id) ?? null;
    setBusy(true);
    setUndoError(null);
    const ok = await deleteWorkout(id);
    await reload();
    setPendingDelete(null);
    setBusy(false);
    if (!ok) {
      setUndoError("删除没成功：浏览器没让写本地存储。先清一点空间再试。");
      return;
    }
    if (target) {
      setSnapshot(target);
      undo.start(target.sessionName);
    }
  }

  async function handleUndo() {
    if (!snapshot) return;
    setBusy(true);
    setUndoError(null);
    const result = await restoreWorkout(snapshot);
    setBusy(false);
    if (result === "failed") {
      setUndoError("撤销没成功：浏览器没让写本地存储。这条记录这次真的没了。");
      return;
    }
    if (result === "conflict") {
      setUndoError("撤销没成功：同一条记录已经被另一个标签页改过了，别覆盖它。");
      return;
    }
    setSnapshot(null);
    undo.clear();
    await reload();
  }

  const hasDemo = items.some((w) => isDemoId(w.id));

  return (
    <div className="flex flex-col gap-6">
      {hasDemo && (
        <DemoBanner
          onClear={async () => {
            const demoIds = items.filter((w) => isDemoId(w.id)).map((w) => w.id);
            setBusy(true);
            await Promise.all(demoIds.map((id) => deleteWorkout(id)));
            await reload();
            setBusy(false);
          }}
          busy={busy}
        />
      )}

      {snapshot && undo.pending && (
        <UndoBanner
          label={snapshot.sessionName}
          secondsLeft={undo.secondsLeft}
          busy={busy}
          onUndo={() => void handleUndo()}
          onDismiss={() => {
            undo.clear();
            setSnapshot(null);
          }}
        />
      )}

      {undoError && (
        <p role="alert" className="border border-accent/50 border-l-2 bg-accent/[0.08] px-4 py-2.5 text-[12px] text-accent">
          {undoError}
        </p>
      )}

      <SectionTitle
        index="01"
        label="训练记录"
        en="Workouts"
        aside={hasMore ? `已显示 ${items.length} 条` : `${items.length} 条`}
      />

      {loading ? (
        <p className="py-8 text-center text-[12px] text-muted">读取本地日志…</p>
      ) : items.length === 0 ? (
        <EmptyState
          title="还没有任何训练记录"
          hint="训练日志的价值不在于记下来那一刻，而在于三周后翻回去看同一动作的重量有没有动。"
          action={{ href: ROUTES.journalNew, label: "记下第一次训练" }}
        />
      ) : (
        /*
         * 真表格（docs/17 #25）：之前是一串卡片，视觉没问题，但读屏软件拿到的是
         * 「11月24日 周二 下肢 · 蹲 3 动作 · 7 组 · 2.9 吨 · 60 分」一大段连续文本——
         * 没有办法按列对比，也没办法说「跳到第 2 列」。表格给了列语义和行列关联。
         * 窄屏沿用进度页那套：容器可横向滚动且可聚焦（键盘用户能滚），表头用 scope 绑定列。
         */
        <div className="flex flex-col gap-2">
          {/* 手机上 7 列放不下：与其偷偷裁掉，不如说清楚可以滑（容器也可聚焦，键盘能滚） */}
          <p className="text-[10.5px] text-muted sm:hidden" data-table-hint>
            这张表有 7 列，左右滑动看全。
          </p>
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="group"
            aria-label="训练记录表，内容较宽时可横向滚动"
          >
          <table className="w-full min-w-[620px] border-collapse text-left" data-workout-table>
            <caption className="sr-only">
              训练记录：日期、主题、动作数、组数、总容量与时长。点主题进详情。
            </caption>
            <thead>
              <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                <th scope="col" className="py-2 pr-3 font-normal">日期</th>
                <th scope="col" className="py-2 pr-3 font-normal">训练</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">动作</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">组</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">总容量</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">时长</th>
                <th scope="col" className="py-2 pl-3 text-right font-normal">操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((log, i) => {
                const t = totals[i];
                const ids = Array.from(new Set(log.sets.map((s) => s.exerciseId)));
                const names = ids
                  .map((id) => exerciseIndex?.get(id)?.nameZh ?? "未知动作")
                  .slice(0, 4);
                return (
                  <tr
                    key={log.id}
                    className="group border-b border-line align-top transition-colors hover:bg-surface/40"
                    data-workout-row
                  >
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] text-muted">
                      {formatDate(log.date)}
                    </td>
                    <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                      <span className="flex flex-wrap items-baseline gap-2">
                        <Link
                          href={ROUTES.workoutLog(log.id)}
                          className="text-[14.5px] font-bold text-ink hover:text-accent"
                        >
                          {log.sessionName}
                        </Link>
                        {isDemoId(log.id) && (
                          <span className="shrink-0 border border-line px-1.5 py-0.5 text-[9px] text-muted">
                            示例
                          </span>
                        )}
                        {queued.has(log.id) && (
                          <QueuedChip status={queued.get(log.id) ?? "pending"} />
                        )}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted">
                        {names.join(" / ")}
                        {ids.length > 4 && " 等"}
                      </span>
                    </th>
                    <td className="py-2.5 pl-3 text-right font-mono text-[11px] text-muted">
                      {t.exerciseCount}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-[11px] text-muted">
                      {t.setCount}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-[11px] text-muted">
                      {formatVolume(t.volume)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-[11px] text-muted">
                      {log.durationMin ?? 0} 分
                    </td>
                    <td className="whitespace-nowrap py-2.5 pl-3 text-right">
                      {pendingDelete === log.id ? (
                        <span className="flex items-baseline justify-end gap-2">
                          <span className="text-[11px] text-muted">确认删除？</span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(log.id)}
                            className="tap border border-accent/60 px-2 py-0.5 text-[11px] text-accent hover:bg-accent hover:text-[rgb(var(--accent-ink))] disabled:opacity-50"
                          >
                            删除
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(null)}
                            className="tap text-[11px] text-muted hover:text-ink"
                          >
                            取消
                          </button>
                        </span>
                      ) : (
                        <span className="flex items-baseline justify-end gap-3">
                          <Link
                            href={ROUTES.workoutLog(log.id)}
                            // 不再写 aria-label：可见文字是「详情 →」，而 aria-label 写的是
                            // 「查看 <主题>」，两者不一致会触发 WCAG 2.5.3（label-content-name-mismatch）。
                            // 行首的 <th scope="row"> 已经给出上下文，读屏会连读。
                            className="text-[11px] text-muted transition-colors hover:text-accent"
                          >
                            详情 →
                          </Link>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(log.id)}
                            className="tap text-[11px] text-muted opacity-0 transition-opacity hover:text-accent focus:opacity-100 group-hover:opacity-100"
                          >
                            删除
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>

          {/* M6-2：一页 50 条。还有更多时不自动预取——用户滚到底才点，流量花在真要看的东西上。 */}
          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                data-load-more
                disabled={loadingMore}
                onClick={() => void loadMore()}
                className="tap border border-line px-4 py-2 text-[11px] text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
              >
                {loadingMore ? "加载中…" : "加载更多训练"}
              </button>
            </div>
          )}

          {/* 到底了就说清楚，别让用户怀疑是不是还有没加载出来的 */}
          {!hasMore && items.length > JOURNAL_PAGE_SIZE && (
            <p className="pt-1 text-center font-mono text-[10.5px] text-muted" data-list-end>
              没有更多了 · 共 {items.length} 条
            </p>
          )}

          {/* 读屏才知道的加载播报：看得见的人看列表长度就够了 */}
          <p role="status" aria-live="polite" className="sr-only" data-load-more-status>
            {announcement}
          </p>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-muted">
        点标题进详情可以「编辑这条记录」——改的是整组列表，一处改错就整张表重填一遍。
        删掉之后有 10 秒后悔窗口；窗口一过就真没了，本版没有回收站。
      </p>
    </div>
  );
}
