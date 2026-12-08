import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { JournalTabs, WorkoutListPanel } from "@/features/journal";

export const metadata: Metadata = { title: "训练记录" };

export default function JournalWorkoutPage() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.1"
        kicker="Journal · Workout"
        title="训练记录"
        titleEn="Workout Log"
        description="逐组记录训练；登录后同步到云端。"
      />

      <JournalTabs />
      <WorkoutListPanel />
    </div>
  );
}
