import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { JournalTabs, RoutineForm } from "@/features/journal";

export const metadata: Metadata = { title: "新建计划" };

export default function RoutineNewPage() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.5.1"
        kicker="Journal · New routine"
        title="新建计划"
        titleEn="New Routine"
        description="一个动作一行，组数和次数写在那一行里。重量不写——那是当场的事。"
      />

      <JournalTabs />
      <RoutineForm mode="create" />
    </div>
  );
}
