import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = {
  title: "离线",
  description: "没有网络时的兜底页。",
};

/**
 * `/offline` 兜底页（M4-1）。
 *
 * 它必须**完全不依赖客户端 JS 与网络**：SW 在导航请求失败时直接返回它。
 * 所以这里是纯服务端组件、纯静态文案，一个交互都没有。
 */
export default function OfflinePage() {
  return (
    <>
      <PageHeader
        index="05"
        kicker="Offline"
        title="现在连不上网"
        titleEn="Offline"
        description="这一页是提前存在设备上的。你之前看过的页面可能还能打开；没看过的打不开。"
      />

      <div className="mt-8 space-y-6 border border-line bg-surface p-6">
        <p className="text-[13px] leading-relaxed text-muted">
          本机记的东西不会丢：训练、饮食、体重都存在这台设备的浏览器里，联网后照常能看。
          如果你登录了云端模式，断网时记的那几笔会先排队，联网后自动补上去。
        </p>
        <div className="flex flex-wrap gap-3 text-[12px]">
          <Link
            href={ROUTES.journal}
            className="border border-accent px-3 py-1.5 text-accent transition-colors hover:bg-accent hover:text-[rgb(var(--accent-ink))]"
          >
            回到日志
          </Link>
          <Link
            href={ROUTES.home}
            className="border border-line px-3 py-1.5 text-muted transition-colors hover:border-accent/60 hover:text-accent"
          >
            回到首页
          </Link>
        </div>
      </div>
    </>
  );
}
