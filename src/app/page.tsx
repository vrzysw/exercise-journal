import Link from "next/link";
import { ModuleCard } from "@/components/home/ModuleCard";
import { JournalStatusLine } from "@/components/home/JournalStatusLine";
import { HOME_STATS } from "@/lib/home-stats";
import { DAILY_MODULES, LIBRARY_MODULES, ROUTES } from "@/lib/routes";

export default function HomePage() {
  return (
    <div className="flex flex-col gap-12">
      {/* HERO */}
      <section className="relative -mx-5 overflow-hidden px-5 pb-2 pt-6">
        <div className="pointer-events-none absolute inset-0 grid-veil" aria-hidden />
        <div className="relative">
          <p className="font-mono text-label uppercase text-accent">
            Fitness knowledge prototype
          </p>
          <h1 className="mt-6 text-display font-black">
            先读懂身体，
            <br />
            再动<span className="text-accent">。</span>
          </h1>
          <p className="mt-6 max-w-xl text-[14px] leading-relaxed text-muted">
            四大方向的内容骨架：肌肉、器械、用餐、日志。第一轮内容已经填满——
            每块肌肉的起止点能查到出处，每台器械说明它练哪、怎么调，每个动作有要点也有风险，
            食物数字全部来自 USDA。日志能记一笔，刷新不丢。
          </p>

          <dl className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-line pt-5">
            {HOME_STATS.map(([value, label]) => (
              <div key={label} className="flex items-baseline gap-2">
                <dt className="font-mono text-[15px] font-bold text-ink">{value}</dt>
                <dd className="text-[12px] text-muted">{label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* 三个查阅型入口 + 一个每日入口 */}
      <section aria-labelledby="modules-heading">
        <div className="mb-5 flex items-end justify-between">
          <h2
            id="modules-heading"
            className="font-mono text-label uppercase text-muted"
          >
            Modules · 四大方向
          </h2>
          <span className="font-mono text-[11px] text-muted">01 — 04</span>
        </div>

        <div className="grid gap-px bg-line sm:grid-cols-3">
          {LIBRARY_MODULES.map((module) => (
            <ModuleCard key={module.id} module={module} />
          ))}
        </div>

        <div className="mt-3">
          {DAILY_MODULES.map((module) => (
            <ModuleCard
              key={module.id}
              module={module}
              featured
              footnote={<JournalStatusLine />}
            />
          ))}
        </div>
      </section>

      {/* 范围说明 */}
      <section className="grid gap-px bg-line md:grid-cols-3">
        {[
          {
            title: "现在能做什么",
            // 一条一件事：写成一段长句子没人读，而且每次加功能都得重排整段
            items: [
              "查 60 块肌肉（含 35 块逐条可回查的扩展）、40 台器械、120 个动作、200 条 USDA 食物与 20 组餐食",
              "记训练、饮食、身体指标，刷新不丢（只在这台浏览器里）",
              "训练与身体指标可以改、饮食逐条可删，删掉后都有 10 秒撤销",
              "体重趋势图能按 7 / 30 / 90 天看",
              "训练计划可以写成模板，点「从这份开始练」摊成一行一组",
              "数据能导出成 JSON（可再导回来）和三个 CSV",
              "首页日志卡会说「上次训练在几天前」，详情页能把这一次训练导成 .ics",
              "食物库能按营养素反查：「蛋白 ≥ 20g / 热量 ≤ 150kcal（每 100g）」这类问题一次筛出来",
            ],
          },
          {
            title: "现在还不能做什么",
            body: "自动备份、多人协作、训练历史的版本回看。这些排在后面。",
          },
          {
            title: "为什么这样搭",
            body: "契约层（纯类型）/ 数据层（repository 唯一入口）/ 视图层（按模块切分）。改模型不碰 UI，换后端只改一层。",
          },
        ].map((item) => (
          <div key={item.title} className="bg-bg p-6">
            <h3 className="text-[13px] font-bold">{item.title}</h3>
            {"items" in item && item.items ? (
              <ul className="mt-3 space-y-2">
                {item.items.map((line) => (
                  <li key={line} className="flex gap-2 text-[12px] leading-relaxed text-muted">
                    <span aria-hidden="true" className="mt-[6px] size-1 shrink-0 bg-accent" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[12px] leading-relaxed text-muted">{item.body}</p>
            )}
          </div>
        ))}
      </section>

      {/* 免责 */}
      <section className="border-l-2 border-accent pl-4">
        <p className="text-[12px] leading-relaxed text-muted">
          全站内容仅供健身知识学习与训练参考，<strong className="text-ink">非医疗建议</strong>。
          详见
          <Link href={ROUTES.disclaimer} className="ml-1 text-ink underline decoration-line underline-offset-4 hover:decoration-accent">
            免责声明
          </Link>
          。
        </p>
      </section>
    </div>
  );
}
