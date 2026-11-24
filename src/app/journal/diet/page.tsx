import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { DietLogPanel, JournalTabs } from "@/features/journal";

export const metadata: Metadata = { title: "饮食日志" };

export default function JournalDietPage() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.2"
        kicker="Journal · Diet"
        title="饮食日志"
        titleEn="Diet Log"
        description="本阶段只读：展示「某天某餐吃了多少克」这个数据形状，录入留给真正接营养目标的那一步。"
      />

      <JournalTabs />
      <DietLogPanel />
    </div>
  );
}
