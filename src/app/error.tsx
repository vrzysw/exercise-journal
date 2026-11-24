"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ROUTES } from "@/lib/routes";
import { reportError } from "@/lib/report";

/**
 * 路由级错误边界（阶段二 M0-3）。
 *
 * 它接住的是"这一页渲染时抛了错"，而不是整个应用崩掉：
 * 页头页脚与导航还在，用户能靠它们离开，不用后退重开整个站。
 *
 * 两个刻意的取舍：
 *   1. 不显示原始堆栈给用户看（英文栈对普通访问者是无意义的噪音），
 *      但 `digest` 要露出来——它是把"用户截图"和"服务器日志"对上的唯一线索；
 *   2. 不做自动重试。自动重试对确定性错误（数据坏了、代码 bug）只会刷屏，
 *      让用户自己按"再试一次"，失败也失败得明白。
 */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [detailOpen, setDetailOpen] = useState(false);

  useEffect(() => {
    reportError(error, { where: "app/error", digest: error.digest });
  }, [error]);

  return (
    <div className="flex min-h-[52vh] flex-col justify-center gap-6">
      <p className="font-mono text-label uppercase text-accent">500 · Page crashed</p>
      <h1 className="text-display font-black">这一页没打开。</h1>
      <p className="max-w-md text-[14px] leading-relaxed text-muted">
        页面里有一步抛了错，不是你操作错了。可以先按「再试一次」——多半是偶发；如果反复出现，
        先回首页从别的入口进，别在同一个页面上反复撞。
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="w-fit border border-accent bg-accent px-4 py-2.5 text-[13px] font-bold text-[rgb(var(--accent-ink))] transition-opacity hover:opacity-90"
        >
          再试一次
        </button>
        <Link
          href={ROUTES.home}
          className="w-fit border border-line px-4 py-2.5 text-[13px] transition-colors duration-150 hover:border-accent hover:text-accent"
        >
          返回首页 →
        </Link>
      </div>

      <div className="border-t border-line pt-4">
        <button
          type="button"
          onClick={() => setDetailOpen((v) => !v)}
          className="font-mono text-[11px] text-muted/70 transition-colors hover:text-accent"
          aria-expanded={detailOpen}
        >
          {detailOpen ? "收起技术细节" : "技术细节（报给开发者时带上）"}
        </button>
        {detailOpen && (
          <dl className="mt-3 flex flex-col gap-1.5 font-mono text-[11px] leading-relaxed text-muted">
            <div className="flex gap-2">
              <dt className="shrink-0 text-muted/50">message</dt>
              <dd className="break-all text-ink/80">{error.message || "（空）"}</dd>
            </div>
            {error.digest && (
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted/50">digest</dt>
                <dd className="break-all text-ink/80">{error.digest}</dd>
              </div>
            )}
            <div className="flex gap-2">
              <dt className="shrink-0 text-muted/50">time</dt>
              <dd>{new Date().toLocaleString("zh-CN")}</dd>
            </div>
          </dl>
        )}
      </div>
    </div>
  );
}
