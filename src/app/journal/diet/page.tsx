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
        description="记「某天某餐吃了多少克」，营养值按 USDA 每 100g 现算。只能从库里选食物，不接受手填数字；删掉一条有 10 秒撤销。"
      />

      <JournalTabs />
      <DietLogPanel />
    </div>
  );
}
