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
        description="导出或导入一份日志文件；登录账号的云端数据可随时拉回。"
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
