import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { ROUTES } from "@/lib/routes";

export const metadata: Metadata = { title: "隐私说明" };

/**
 * 这一页的规矩：**每一句都必须能在代码里找到对应**。
 *
 * 写隐私页最容易犯的错是声明一些做不到的事（"我们加密存储你的数据"、"我们不会分享给第三方"），
 * 一旦实现改了、这页没改，就是在骗人。所以下面每条后面都跟着"在哪能看到"。
 * 改数据存储方式时，这页要一起改——`tests/unit/privacy.test.ts` 会盯着几个关键事实。
 */
const SECTIONS = [
  {
    title: "这个应用会存你什么",
    body: "只有你自己记的东西：训练记录（含每组重量/次数）、饮食条目、身体指标、训练计划。没有姓名、手机号、位置、通讯录，也没有任何行为埋点。",
  },
  {
    title: "不登录时：只存在这台浏览器",
    body: "数据写在浏览器的 localStorage 里（键名 exercise.journal.v2），不会上传到任何服务器。清除站点数据、换设备、换浏览器都会丢——这是 localStorage 的性质，不是 bug。建议定期在「数据与备份」页导出一份 JSON。",
  },
  {
    title: "登录后（可选）：存到 Supabase",
    body: "用邮箱魔法链接登录，Supabase 侧保存你的邮箱与用户 id；日志写进 7 张表（workouts / workout_sets / body_metrics / diet_entries / routines / routine_items / profiles），每张表都开了行级安全（RLS），策略是 owner_id = auth.uid()。换句话说：别人的登录态读不到你的行，匿名用户（anon 角色）连表都碰不到。",
  },
  {
    title: "谁看得到",
    body: "只有你和数据库管理员（也就是这个原型的所有者）。没有第三方分析、没有广告脚本、没有把数据卖给谁的接口——全站只有一个外部服务：Supabase（登录与数据库）。",
  },
  {
    title: "会话是怎么记住的",
    body: "登录后 Supabase 会在浏览器里放一个会话凭证（cookie / localStorage），用来证明「这条请求是你」。退出登录会清掉它，并把界面切回本机模式。",
  },
  {
    title: "你怎么把数据拿走",
    body: "「数据与备份」页可以导出 journal.json（带版本号，能再导回来）和三个 CSV（训练 / 组次 / 体重，给人看）。单个训练还能导出成 .ics 交给系统日历。导出不经过任何服务器，文件直接在你的浏览器里生成。",
  },
  {
    title: "你怎么删",
    body: "「数据与备份」页最下面的「删除我的全部记录」：本机 localStorage 清空；如果登录了，云端那 7 张表里属于你的行也一起删掉（不是隐藏、不是打标记，是 DELETE）。删完没有回收站。只想退出云端？用页头的「退出」即可，本机数据不受影响。",
  },
  {
    title: "健康数据的敏感性",
    body: "体重、体脂、腰围属于个人信息里比较敏感的一类。这个原型不把它当医疗记录用，也不跟任何机构共享；但如果你把导出的文件发给别人，那就是你自己在分享——文件里是明文。",
  },
  {
    title: "这份说明本身",
    body: "原型阶段写不出正式的法律文件，但可以保证不说做不到的事：本页每一条都对应界面上的一个按钮或代码里的一段逻辑。如果你发现哪句和实际行为不符，那就是 bug。",
  },
];

export default function PrivacyPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        kicker="Legal"
        title="隐私说明"
        titleEn="Privacy"
        description="数据存在哪、谁能看到、怎么删干净——三件事说清楚，别的一句话都不用写。"
      />

      <div className="divide-y divide-line border-y border-line">
        {SECTIONS.map((section, i) => (
          <section key={section.title} className="grid gap-3 py-6 md:grid-cols-[200px_1fr] md:gap-8">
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

      <p className="text-[12px] leading-relaxed text-muted">
        相关：
        <Link href={ROUTES.journalData} className="mx-1 underline underline-offset-4 hover:text-accent">
          数据与备份
        </Link>
        ·
        <Link href={ROUTES.terms} className="mx-1 underline underline-offset-4 hover:text-accent">
          使用条款
        </Link>
        ·
        <Link href={ROUTES.disclaimer} className="mx-1 underline underline-offset-4 hover:text-accent">
          免责声明
        </Link>
      </p>
    </div>
  );
}
