import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { JournalTabs, OverviewPanel } from "@/features/journal";

export const metadata: Metadata = { title: "健身日志" };

export default function JournalPage() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04"
        kicker="Journal"
        title="健身日志"
        titleEn="Training Journal"
        description="训练、饮食、身体指标三类记录，存在浏览器本地（localStorage）。日志域与知识库域权限模型不同（owner-only vs public-read），所以它单独一个 store。"
      />

      <JournalTabs />
      <OverviewPanel />
    </div>
  );
}
