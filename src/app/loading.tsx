/**
 * 路由级加载骨架（阶段二 M0-3）。
 *
 * 为什么要有：这些页面是 server component + async 仓储，导航时浏览器会先停在
 * 上一屏不动（等 RSC 回来）。没有 loading.tsx 时，慢就是"点了没反应"；
 * 有了它，至少能看出"正在换页"。
 *
 * 为什么是骨架而不是转圈：骨架把"将要出现的排版"先占住，内容填进来时不跳版；
 * 转圈会让整页内容一次性顶进来，视线要重新找位置。
 * 骨架形状故意只做粗块（标题条 / 筛选条 / 卡片网格），不做逐字占位——
 * 那些在真实排版变化时会立刻显得假。
 */
export default function Loading() {
  return (
    <div className="flex flex-col gap-8" role="status" aria-live="polite" aria-busy>
      <span className="sr-only">正在载入页面…</span>

      {/* 页头：kicker + 大标题 + 两行说明 */}
      <div className="flex flex-col gap-4">
        <div className="h-3 w-28 animate-pulse bg-surface" />
        <div className="h-12 w-3/4 animate-pulse bg-surface md:h-14" />
        <div className="flex flex-col gap-2">
          <div className="h-3 w-full max-w-xl animate-pulse bg-surface" />
          <div className="h-3 w-2/3 max-w-md animate-pulse bg-surface" />
        </div>
      </div>

      {/* 统计条 */}
      <div className="flex gap-8 border border-line px-4 py-3.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-baseline gap-2">
            <div className="h-4 w-8 animate-pulse bg-surface" />
            <div className="h-3 w-12 animate-pulse bg-surface" />
          </div>
        ))}
      </div>

      {/* 筛选条 */}
      <div className="flex flex-wrap gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-7 w-16 animate-pulse bg-surface" />
        ))}
      </div>

      {/* 卡片网格 */}
      <div className="grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3 bg-bg p-5">
            <div className="h-3 w-10 animate-pulse bg-surface" />
            <div className="h-5 w-3/5 animate-pulse bg-surface" />
            <div className="h-3 w-full animate-pulse bg-surface" />
            <div className="h-3 w-4/5 animate-pulse bg-surface" />
          </div>
        ))}
      </div>
    </div>
  );
}
