import Link from "next/link";

/**
 * 库检索：一个 GET 表单，条件全在 URL 上。
 *
 * 不做客户端即时过滤——这三个库分别有 60 / 20+ / 200 条，
 * 服务端渲染一次比把全量数据塞给客户端更轻，刷新与分享也天然可用。
 */
export function SearchField({
  action,
  query,
  placeholder,
  clearHref,
  hidden,
}: {
  action: string;
  query: string;
  placeholder: string;
  clearHref: string;
  hidden?: Record<string, string | undefined>;
}) {
  return (
    <form
      method="get"
      action={action}
      role="search"
      data-search-form
      className="flex flex-wrap items-center gap-2 border-y border-line py-3"
    >
      <label htmlFor="library-search" className="sr-only">
        搜索
      </label>
      <input
        id="library-search"
        type="search"
        name="q"
        defaultValue={query}
        placeholder={placeholder}
        autoComplete="off"
        className="min-w-0 flex-1 border border-line bg-transparent px-3 py-2 text-[14px] text-ink placeholder:text-muted focus:border-accent focus:outline-none"
      />
      {Object.entries(hidden ?? {}).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <button
        type="submit"
        className="tap border border-accent bg-accent px-4 py-2 text-[12px] font-bold text-[rgb(var(--accent-ink))]"
      >
        搜索
      </button>
      {query ? (
        <Link
          href={clearHref}
          className="text-[12px] text-muted underline decoration-line underline-offset-4 hover:text-accent"
        >
          清除
        </Link>
      ) : null}
    </form>
  );
}

/** 大小写不敏感的多字段包含匹配；q 为空视为全部命中。 */
export function matchesQuery(query: string, ...fields: readonly (string | null | undefined)[]) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => (field ?? "").toLowerCase().includes(needle));
}

/** 保留其它条件、只去掉 q 的链接。 */
export function withoutQuery(
  basePath: string,
  params: Record<string, string | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value && key !== "q") search.set(key, value);
  }
  const qs = search.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}
