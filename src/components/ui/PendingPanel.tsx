interface PendingPanelProps {
  /** 计划在哪一步填充 */
  plannedIn: string;
  /** 该页将来承载的实体 */
  entities: string[];
  /** 一句说明，避免占位页看起来像半成品 bug */
  note?: string;
}

/**
 * 占位面板：明确声明"这页是有意留空的"，并列出将来承载的实体。
 * 步骤 3–6 会把它逐个替换成真实内容。
 */
export function PendingPanel({ plannedIn, entities, note }: PendingPanelProps) {
  return (
    <section
      aria-label="待填充区域"
      className="mt-8 border border-dashed border-line bg-surface/40 p-6 md:p-8"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="border border-accent/60 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
          待填充 · {plannedIn}
        </span>
        <span className="text-[12px] text-muted">结构已定，内容在后续步骤落地</span>
      </div>

      <ul className="mt-6 grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
        {entities.map((entity) => (
          <li
            key={entity}
            className="flex items-center gap-3 bg-bg px-4 py-4 font-mono text-[12px] text-ink/80"
          >
            <span className="h-1 w-1 shrink-0 bg-accent" aria-hidden />
            {entity}
          </li>
        ))}
      </ul>

      {note && <p className="mt-5 max-w-2xl text-[12px] leading-relaxed text-muted">{note}</p>}
    </section>
  );
}
