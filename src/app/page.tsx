import Link from "next/link";
import { ModuleCard } from "@/components/home/ModuleCard";
import { DAILY_MODULES, LIBRARY_MODULES, ROUTE_COUNT, ROUTES } from "@/lib/routes";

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
            四大方向的内容骨架：肌肉、器械、用餐、日志。这一版只立结构、不追功能——
            每个模块都有入口、分类轴与字段定义，内容在后续步骤逐块填入。
          </p>

          <dl className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-line pt-5">
            {[
              ["4", "内容模块"],
              [String(ROUTE_COUNT), "规划路由"],
              ["3 层", "抗震结构"],
              ["0", "真实后端"],
            ].map(([value, label]) => (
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
          <span className="font-mono text-[11px] text-muted/70">01 — 04</span>
        </div>

        <div className="grid gap-px bg-line sm:grid-cols-3">
          {LIBRARY_MODULES.map((module) => (
            <ModuleCard key={module.id} module={module} />
          ))}
        </div>

        <div className="mt-3">
          {DAILY_MODULES.map((module) => (
            <ModuleCard key={module.id} module={module} featured />
          ))}
        </div>
      </section>

      {/* 范围说明 */}
      <section className="grid gap-px bg-line md:grid-cols-3">
        {[
          {
            title: "本阶段做什么",
            body: "四大模块的入口、概览、分类字段、示例卡片、详情占位。结构对、能跑、能看。",
          },
          {
            title: "本阶段不做什么",
            body: "登录支付、AI 训练计划、复杂统计图表、真实营养数据库、真实后端。",
          },
          {
            title: "为什么这样搭",
            body: "契约层（纯类型）/ 数据层（repository 唯一入口）/ 视图层（按模块切分）。改模型不碰 UI。",
          },
        ].map((item) => (
          <div key={item.title} className="bg-bg p-6">
            <h3 className="text-[13px] font-bold">{item.title}</h3>
            <p className="mt-3 text-[12px] leading-relaxed text-muted">{item.body}</p>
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
