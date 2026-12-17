import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "免责声明" };

const SECTIONS = [
  {
    title: "非医疗建议",
    body: "本应用提供的解剖、器械、营养与训练内容，仅用于健身知识学习与训练参考，不构成医疗诊断、治疗方案、康复建议或营养处方。任何训练或饮食调整前，请咨询具备资质的医生、物理治疗师或注册营养师。",
  },
  {
    title: "数据与准确性",
    body: "内容分三种出处，界面上如实标注：营养数字来自 USDA FoodData Central（每条带 fdcId，可回查原条目）；解剖字段来自教材条目，只收录已校对的部分，其余显式标注「待校对」；动作要领与器械用法属编辑整理的通用做法，标「编辑内容」，不假装有权威出处。",
  },
  {
    title: "风险自担",
    body: "训练存在受伤风险。请根据自身状况选择强度，注意器械安全装置与动作规范。出现疼痛、眩晕或其他不适时立即停止并就医。",
  },
  {
    title: "范围与版本",
    body: "v0.2（原型阶段）：四大方向内容已填满第一轮（肌肉 60 / 器械 40 / 动作 120 / 食物 200 / 餐食 20），日志可新增、编辑与删除（训练删除后有 10 秒撤销窗口，饮食逐条可删也可撤销，窗口一过就无法找回）。数据可导出成 JSON（带版本号，能再导回来）和三个 CSV，也能从 JSON 恢复；首页日志卡会显示上次训练在几天前，单次训练可导出成 .ics 交给系统日历（只导这一次，不是备份）。可选登录（邮箱魔法链接）后日志同步到云端，断网时的写操作会排队、联网自动补；云端数据每天由 GitHub Actions 自动 pg_dump 备份（artifact 保留 30 天，恢复最可靠的路仍是导出的 JSON）；可以装到桌面（PWA），断网也能打开看过的页面。还没有：食物库里按营养素反查、一键恢复。不登录时记录只保存在本地浏览器，清除站点数据即丢失，所以定期导出一份仍是唯一的保险。",
  },
];

export default function DisclaimerPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        kicker="Legal"
        title="免责声明"
        titleEn="Disclaimer"
        description="这不是法律文件，是把「什么能用、什么不能信」讲清楚的一段话。"
      />

      <div className="divide-y divide-line border-y border-line">
        {SECTIONS.map((section, i) => (
          <section key={section.title} className="grid gap-3 py-6 md:grid-cols-[160px_1fr] md:gap-8">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-[11px] text-muted">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h2 className="text-[14px] font-bold">{section.title}</h2>
            </div>
            <p className="max-w-2xl text-[13px] leading-relaxed text-muted">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
