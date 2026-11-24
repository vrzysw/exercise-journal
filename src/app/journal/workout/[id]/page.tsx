import type { Metadata } from "next";
import { JournalTabs, WorkoutDetailPanel } from "@/features/journal";

export const metadata: Metadata = { title: "训练详情" };

export default async function WorkoutLogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="flex flex-col gap-6">
      <JournalTabs />
      <WorkoutDetailPanel id={id} />
    </div>
  );
}
