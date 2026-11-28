import Link from "next/link";
import { cn } from "@/lib/cn";

export interface FilterOption {
  value: string;
  label: string;
}

interface FilterRowProps {
  /** 左侧轴名，如 "REGION 部位" */
  label: string;
  /** URL 参数名，如 "region" */
  param: string;
  options: FilterOption[];
  /** 当前值，null = 未筛选 */
  current: string | null;
  basePath: string;
  /** 其它参数，切换某一轴时要保留 */
  query?: Record<string, string | undefined>;
  allLabel?: string;
  className?: string;
}

/**
 * 筛选轴：**纯链接**，不写客户端状态。
 *
 * 为什么不用 useState 做客户端筛选：
 * 1) 筛选结果要能分享、能刷新、能被搜索引擎按分类收录；
 * 2) 服务端筛选意味着换 Supabase 后是一条 SQL where，而不是把全表拉到前端再 filter；
 * 3) 少一个 "use client" 边界，就少一处将来要拆的水合问题。
 *
 * 代价：每次点击是一次导航（有 loading 感）。等数据量真的大到需要即时响应，
 * 再升级成客户端筛选也不迟——那时接口已经是异步的了。
 */
export function FilterRow({
  label,
  param,
  options,
  current,
  basePath,
  query = {},
  allLabel = "全部",
  className,
}: FilterRowProps) {
  const buildHref = (value: string | null): string => {
    const params = new URLSearchParams();
    for (const [key, v] of Object.entries(query)) {
      if (v && key !== param) params.set(key, v);
    }
    if (value) params.set(param, value);
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const chip = (active: boolean) =>
    cn(
      "tap inline-flex items-center border px-2.5 py-1 text-[12px] leading-none transition-colors",
      active
        ? "border-accent/70 bg-accent/10 text-ink"
        : "border-line text-muted hover:border-lineStrong hover:text-ink",
    );

  return (
    <div
      className={cn(
        "flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:gap-5",
        className,
      )}
    >
      <span className="shrink-0 pt-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
        {label}
      </span>
      <ul className="flex flex-wrap gap-2">
        <li>
          <Link
            href={buildHref(null)}
            aria-current={current === null ? "true" : undefined}
            className={chip(current === null)}
          >
            {allLabel}
          </Link>
        </li>
        {options.map((opt) => (
          <li key={opt.value}>
            <Link
              href={buildHref(opt.value)}
              aria-current={current === opt.value ? "true" : undefined}
              className={chip(current === opt.value)}
            >
              {opt.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
