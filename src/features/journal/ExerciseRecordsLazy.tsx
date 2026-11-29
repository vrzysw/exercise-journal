"use client";

import dynamic from "next/dynamic";

/**
 * 「你的记录」的懒加载壳。
 *
 * 为什么不在页面里直接 import：这一块要读日志仓储（adapter / outbox / 传输层），
 * 实测把动作详情页的首屏 JS 从 ~76 kB 顶到 176 kB。而动作详情页是**查资料**的页面，
 * 大多数人只读动作要点，看不到自己的记录（第一条记录之前它是空态）。
 *
 * 所以拆成一个动态 chunk：首屏只留一个同尺寸的骨架，水合后再去读 localStorage。
 * 代价是骨架会闪一下；换来的是查动作不再为日志付钱。
 */
const ExerciseRecords = dynamic(() => import("./ExerciseRecords").then((m) => m.ExerciseRecords), {
  ssr: false,
  loading: () => (
    <section
      aria-busy="true"
      className="flex flex-col gap-3 border-t border-line pt-8"
      data-exercise-records-loading
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
          Your records · 你的记录
        </span>
        <span className="font-mono text-[11px] text-muted">读取中…</span>
      </div>
      <div className="h-[74px] border border-line bg-surface/30" />
    </section>
  ),
});

export interface ExerciseRecordsLazyProps {
  exerciseId: string;
  exerciseNameZh: string;
}

export function ExerciseRecordsLazy(props: ExerciseRecordsLazyProps) {
  return <ExerciseRecords {...props} />;
}
