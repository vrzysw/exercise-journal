import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { JournalTabs, WorkoutForm } from "@/features/journal";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = { title: "改记录" };

/**
 * 修改一条训练记录。
 *
 * 为什么单开一页而不是在详情页就地展开编辑：组次是一张表，
 * 就地展开会把详情页挤成"阅读 + 编辑"两种模式，两边都不好用；
 * 单开一页还能让浏览器后退键有明确含义（改完回详情）。
 */
export default async function EditWorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.5"
        kicker="Journal · Edit entry"
        title="改记录"
        titleEn="Edit Entry"
        description="整组列表一起保存。删掉中间某一组时，后面的组会顺延编号——组次本来就是一个整体。"
      />

      <Link
        href={ROUTES.workoutLog(id)}
        className="w-fit text-[11px] text-muted transition-colors hover:text-accent"
      >
        ← 回到这条记录
      </Link>

      <JournalTabs />
      <WorkoutForm mode="edit" id={id} />

      <div className="border border-line bg-surface/30 px-4 py-3">
        <p className="text-[12px] text-ink">改错了想退回去？</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted/70">
          本版没有「版本历史」，保存就是覆盖。想两版都留着，就在保存前先
          <Link href={ROUTES.journalNew} className="text-accent hover:underline">
            另记一笔
          </Link>
          ——记录比后悔便宜。
        </p>
      </div>
    </div>
  );
}
