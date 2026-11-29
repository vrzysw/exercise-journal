import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";
import { listExercises } from "@/data/repositories";
import { JournalTabs, ProgressPanel } from "@/features/journal";

export const metadata: Metadata = { title: "训练进度" };

/**
 * 进度页（M4-6）：日志按日期存，进度按动作看。
 *
 * 动作名在这里由服务端从知识库查好、当纯数据传下去，
 * 客户端不需要（也不该）为了显示一行名字把 120 条动作全打进首屏包里。
 */
export default async function JournalProgressPage() {
  const exercises = await listExercises();
  const index = exercises.map((e) => ({ id: e.id, slug: e.slug, nameZh: e.nameZh }));

  return (
    <div className="flex flex-col gap-7">
      <PageHeader
        index="04.7"
        kicker="Journal · Progress"
        title="训练进度"
        titleEn="Progress"
        description="同一个动作的各次记录并排放，涨没涨不看感觉。数字只来自你自己记的组次，示例数据不计入。"
      />

      <JournalTabs />
      <ProgressPanel exercises={index} />
    </div>
  );
}
