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
        description="一条记录 = 一次训练 = 若干组（动作 + 次数 + 重量 + RPE）。总容量按「次数 × 重量」现算，不落库。"
      />

      <JournalTabs />
      <WorkoutListPanel />
    </div>
  );
}
