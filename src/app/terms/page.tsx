import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = { title: "使用条款" };

/**
 * 这一页不是法律文件，是把「你能指望什么、不能指望什么」写清楚。
 *
 * 原则同上（见 /privacy）：**不写做不到的承诺**。
 * 尤其不要写"我们会备份你的数据"——这个原型根本不做备份，能救命的只有用户自己导出的 JSON。
 */
const SECTIONS = [
  {
    title: "这是什么",
    body: "EXERCISE 健身知识库（v0.2）：内容包括肌肉、器械、动作、营养与餐食，以及一个只属于你自己的训练日志。它不是医疗器械、不是教练、不是医疗建议。",
  },
  {
    title: "按现状提供，没有服务保证",
    body: "原型阶段没有承诺可用性：随时可能改结构、改数据格式、甚至清空示例数据。**本机数据没有自动备份**（登录后同步到云端的记录由 GitHub Actions 每日 pg_dump 备份，artifact 保留 30 天）——数据丢不丢，最终仍取决于你有没有导出过一份 JSON。",
  },
  {
    title: "账号是可选的",
    body: "不登录就能完整使用（数据只在本机）。登录只是为了换设备时能从云端接着记。一个邮箱一个账号，请不要共用账号：共用意味着对方能看到你的体重与训练记录。",
  },
  {
    title: "内容怎么来的",
    body: "营养数字来自 USDA FoodData Central（每条带 fdcId）；解剖字段只收录已校对的部分，其余显式标「待校对」；动作要领与器械用法标「编辑内容」，是编辑整理的通用做法，不是某本教材原文。发现错误请指出，会改。",
  },
  {
    title: "三维模型从哪来",
    body: "肌肉图谱的三维模型由 Z-Anatomy（https://github.com/Z-Anatomy/Models-of-human-anatomy）导出，原模型以 CC BY-SA 4.0 授权；本站在其基础上做了合并、减面与命名，导出的 muscles.glb 作为衍生作品同样以 CC BY-SA 4.0 提供。模型用于位置与形态示意，不用于医学判断。",
  },
  {
    title: "训练风险由你自己承担",
    body: "任何训练计划都可能有受伤风险。请根据自身状况选择强度，注意器械安全装置与动作规范；有既往伤病、心血管问题或在孕期，先问医生。出现疼痛、眩晕等不适应立即停止。",
  },
  {
    title: "你能做什么",
    body: "记、改、删自己的数据，导出成文件带走，登录后跨设备同步，随时退出登录并删除全部记录。所有写操作都由你自己发起——这个应用不会替你做决定。",
  },
  {
    title: "你不能要求什么",
    body: "不能要求数据永不丢失（请导出备份）、不能要求实时同步（同步可能延迟或失败，界面会显示待同步条数）、不能要求这个原型承担任何间接损失。",
  },
  {
    title: "条款变了怎么办",
    body: "页脚有版本号（当前 v0.2）。改动会体现在这一页与 /privacy 里；原型阶段不做「变更通知」，因为它还没上线给真实用户。",
  },
];

export default function TermsPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        kicker="Legal"
        title="使用条款"
        titleEn="Terms"
        description="一个原型能承诺什么、不能承诺什么。读起来比法律文本短得多。"
      />

      <div className="divide-y divide-line border-y border-line">
        {SECTIONS.map((section, i) => (
          <section key={section.title} className="grid gap-3 py-6 md:grid-cols-[200px_1fr] md:gap-8">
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

      <p className="text-[12px] leading-relaxed text-muted">
        相关：
        <Link href={ROUTES.privacy} className="mx-1 underline underline-offset-4 hover:text-accent">
          隐私说明
        </Link>
        ·
        <Link href={ROUTES.disclaimer} className="mx-1 underline underline-offset-4 hover:text-accent">
          免责声明
        </Link>
        ·
        <Link href={ROUTES.journalData} className="mx-1 underline underline-offset-4 hover:text-accent">
          数据与备份
        </Link>
      </p>
    </div>
  );
}
