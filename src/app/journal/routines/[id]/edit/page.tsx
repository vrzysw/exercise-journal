import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { JournalTabs, RoutineForm } from "@/features/journal";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = { title: "改计划" };

export default async function RoutineEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.5.2"
        kicker="Journal · Edit routine"
        title="改计划"
        titleEn="Edit Routine"
        description="保存就是覆盖这份计划，没有版本历史；已经记过的训练不会被改动。"
      />

      <JournalTabs />

      <Link href={ROUTES.journalRoutines} className="w-fit text-[11px] text-muted hover:text-accent">
        ← 回到计划列表
      </Link>

      <RoutineForm mode="edit" id={id} />
    </div>
  );
}
