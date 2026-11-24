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
        description="体重是日常唯一值得高频记录的指标；腰围次之。体脂率没有可靠设备时留空，比猜一个数字诚实。"
      />

      <JournalTabs />
      <BodyMetricPanel />
    </div>
  );
}
