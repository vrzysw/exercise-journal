import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { JournalTabs, RoutinesPanel } from "@/features/journal";

export const metadata: Metadata = { title: "训练计划" };

export default function RoutinesPage() {
  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.5"
        kicker="Journal · Routines"
        title="训练计划"
        titleEn="Routines"
        description="把常练的几天写成模板：练什么动作、几组、每次几次。点「从这份开始练」就把组次摊进录入表单。"
      />

      <JournalTabs />
      <RoutinesPanel />

      <p className="text-[11px] leading-relaxed text-muted/60">
        这份计划只属于这台浏览器（localStorage），换设备/清缓存就没了；它也不会同步到任何服务器。
      </p>
    </div>
  );
}
