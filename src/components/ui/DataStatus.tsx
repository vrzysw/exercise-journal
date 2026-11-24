interface DataStatusProps {
  items: readonly { label: string; value: string | number }[];
  note?: string;
}

/**
 * 「数据已就绪」条 —— 第 2 步的验收证据。
 * 它从仓储层真实取数，而不是页面里写死的常量：
 * 数字变了说明仓储通了，数字不变说明还在看假数据。
 */
export function DataStatus({ items, note }: DataStatusProps) {
  return (
    <section
      aria-label="数据状态"
      className="flex flex-col gap-3 border border-line bg-surface/40 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
        {items.map((item) => (
          <div key={item.label} className="flex items-baseline gap-2">
            <dt className="sr-only">{item.label}</dt>
            <dd className="font-mono text-[15px] font-bold text-accent">{item.value}</dd>
            <dd className="text-[11px] text-muted">{item.label}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="text-[11px] leading-relaxed text-muted/80 sm:max-w-sm">{note}</p>}
    </section>
  );
}
