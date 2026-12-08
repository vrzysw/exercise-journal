import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { BodyMetricPanel, JournalTabs } from "@/features/journal";

export const metadata: Metadata = { title: "身体指标" };

export default function JournalBodyPage() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.3"
        kicker="Journal · Body"
        title="身体指标"
        titleEn="Body Metrics"
        description="记录体重、腰围；没有可靠设备时体脂率留空。"
      />

      <JournalTabs />
      <BodyMetricPanel />
    </div>
  );
}
