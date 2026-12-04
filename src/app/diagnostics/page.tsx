import type { Metadata } from "next";

import { PageHeader } from "@/components/ui/PageHeader";
import { DiagnosticsPanel } from "@/features/diagnostics";

export const metadata: Metadata = {
  title: "诊断",
};

export default function DiagnosticsPage() {
  return (
    <>
      <PageHeader
        index="05"
        kicker="System · Diagnostics"
        title="诊断"
        titleEn="Diagnostics"
        description="这一页不修任何东西，只把最近发生了什么摊开：哪一步慢、错在哪、有没有排队。导出成 JSON 就能贴给维护者——里面只有操作名与耗时，没有你的记录内容。"
      />
      <DiagnosticsPanel />
    </>
  );
}
