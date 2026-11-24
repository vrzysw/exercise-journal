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
    body: "本版本为粗糙原型，示例数据用于演示信息结构，不保证完整与最新。解剖字段（起点、止点、神经支配）仅包含已校对条目，其余显式标注「待校对」，不做推测填充。",
  },
  {
    title: "风险自担",
    body: "训练存在受伤风险。请根据自身状况选择强度，注意器械安全装置与动作规范。出现疼痛、眩晕或其他不适时立即停止并就医。",
  },
  {
    title: "范围与版本",
    body: "MVP 原型 v0.1：仅完成四大方向的内容框架与核心页面，不含登录支付、AI 训练计划、真实营养数据库与真实后端。数据保存在本地浏览器，清除站点数据即丢失。",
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
              <span className="font-mono text-[11px] text-muted/60">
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
