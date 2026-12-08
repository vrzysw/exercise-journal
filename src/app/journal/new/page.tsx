import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { JournalTabs, WorkoutForm } from "@/features/journal";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = { title: "记一笔" };

/**
 * 从计划开练时带 `?routine=<id>`；从旧记录复制时带 `?from=<id>`。
 * 这里只把 id 往下传，真正的读取在客户端表单里。
 * 不新开一条路由，是为了让「返回」行为与普通录入一致。
 */
export default async function JournalNewPage({
  searchParams,
}: {
  searchParams: Promise<{ routine?: string; from?: string }>;
}) {
  const { routine, from } = await searchParams;

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.4"
        kicker="Journal · New entry"
        title="记一笔"
        titleEn="New Entry"
        description="训练逐组记录。存到浏览器本地，刷新不丢；它不会上传到任何服务器。"
      />

      <JournalTabs />
      <WorkoutForm mode="create" routineId={routine} copyFrom={from} />

      <div className="border border-line bg-surface/30 px-4 py-3">
        <p className="text-[12px] text-ink">只想记体重？</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          身体指标有独立的表单（日期 + 体重 + 可选腰围/体脂），
          <Link href={ROUTES.journalBody} className="text-accent hover:underline">
            去 /journal/body 记
          </Link>
          。不放在这一页，是因为「记一次训练」和「称一次体重」是两种频率的行为。
        </p>
      </div>
    </div>
  );
}
