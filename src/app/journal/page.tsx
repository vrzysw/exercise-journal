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
        description="训练、饮食、身体指标。数据存在这台浏览器，登录后同步到云端。"
      />

      <JournalTabs />
      <OverviewPanel />
    </div>
  );
}
