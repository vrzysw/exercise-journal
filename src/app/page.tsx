import Link from "next/link";
import { ModuleCard } from "@/components/home/ModuleCard";
import { JournalStatusLine } from "@/components/home/JournalStatusLine";
import { HOME_STATS } from "@/lib/home-stats";
import { PROMO_TRIAL_STEPS } from "@/lib/promo";
import { DAILY_MODULES, LIBRARY_MODULES, ROUTES } from "@/lib/routes";

const MODULE_COUNT = LIBRARY_MODULES.length + DAILY_MODULES.length;

export default function HomePage() {
  return (
    <div className="flex flex-col gap-12">
      {/* HERO */}
      <section className="relative -mx-5 overflow-hidden px-5 pb-2 pt-6">
        <div className="pointer-events-none absolute inset-0 grid-veil" aria-hidden />
        <div className="relative">
          <h1 className="mt-2 text-display font-black">
            先读懂身体，
            <br />
            再动<span className="text-accent">。</span>
          </h1>
          <p className="mt-6 max-w-xl text-[14px] leading-relaxed text-muted">
            肌肉、器械、用餐与训练日志。查得到出处，也记得下每一次训练。
          </p>

          {/* M12-2 首屏 CTA：不滚动就能看到「从哪开始」 */}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href={ROUTES.journalNew}
              className="tap inline-flex items-center gap-2 border border-accent bg-accent px-5 py-3 text-[13px] font-bold text-[rgb(var(--accent-ink))] transition-colors hover:brightness-110"
            >
              免注册记第一笔
              <span aria-hidden>→</span>
            </Link>
            <Link
              href={ROUTES.musclesAtlas}
              className="tap inline-flex items-center gap-2 border border-line-strong px-5 py-3 text-[13px] font-bold text-ink transition-colors hover:border-accent hover:text-accent"
            >
              先逛 3D 肌肉图谱
            </Link>
            <Link
              href={ROUTES.about}
              className="tap inline-flex items-center gap-1.5 px-2 py-3 text-[13px] font-bold text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
            >
              这个网站是什么？
            </Link>
          </div>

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
            四大方向
          </h2>
          <span className="font-mono text-[11px] text-muted">{MODULE_COUNT} 个模块</span>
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

      {/* 免注册试一试（M12-3）：本机模式说明 + 三步路径 */}
      <section
        aria-labelledby="try-heading"
        className="border border-line bg-surface/40 p-6 md:p-7"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-accent">
              Try it · 免注册
            </p>
            <h2 id="try-heading" className="mt-2 text-h2 font-black">
              不用注册，先记一笔。
            </h2>
          </div>
          <Link
            href={ROUTES.journalNew}
            className="tap inline-flex items-center gap-2 border border-accent bg-accent px-5 py-3 text-[13px] font-bold text-[rgb(var(--accent-ink))] transition-colors hover:brightness-110"
          >
            直接开始
            <span aria-hidden>→</span>
          </Link>
        </div>
        <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-muted">
          本机模式：不登录也能记训练、体重和饮食，数据存在这台设备上；想换设备时再登录同步，随时可以导出 JSON / CSV。
          第一次打开日志会放进几条标着「示例数据」的记录（demo- 开头），随时能在「数据与备份」里清空。
        </p>
        <ol className="mt-5 grid gap-px bg-line sm:grid-cols-3">
          {PROMO_TRIAL_STEPS.map((step) => (
            <li key={step.no} className="flex flex-col bg-bg p-5">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-accent">
                STEP {step.no}
              </span>
              <h3 className="mt-1.5 text-[18px] font-black leading-tight">{step.title}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{step.body}</p>
              <Link
                href={step.href}
                className="tap mt-auto inline-flex w-fit items-center gap-1.5 pt-3 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
              >
                {step.cta}
                <span aria-hidden>→</span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-[12px] leading-relaxed text-muted">
          想先了解它是什么？
          <Link href={ROUTES.about} className="ml-1 text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent">
            关于这个网站
          </Link>
          <span aria-hidden className="mx-2 text-line-strong">/</span>
          <Link href={ROUTES.promo} className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent">
            看完整宣传介绍
          </Link>
        </p>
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
