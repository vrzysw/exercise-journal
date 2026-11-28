import type { Metadata } from "next";
import { JournalTabs } from "@/features/journal/JournalTabs";
import { DataTransferPanel, MigrateToCloud, OutboxPanel } from "@/features/journal";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = {
  title: "数据与备份",
};

export default function JournalDataPage() {
  return (
    <>
      <PageHeader
        index="04.6"
        kicker="Journal · Data"
        title="数据与备份"
        titleEn="Data & Backup"
        description="日志只存在这台浏览器里。换设备、清缓存、进无痕模式都会让它消失——所以这里能把它导出成一个文件，也能把文件导回来。"
      />
      <JournalTabs />
      <div className="mt-6 space-y-6">
        <OutboxPanel />
        <MigrateToCloud />
        <DataTransferPanel />
      </div>
    </>
  );
}
