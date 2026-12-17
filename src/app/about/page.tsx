import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  listEquipment,
  listExercises,
  listFoods,
  listMealTemplates,
  listMuscles,
} from "@/data/repositories";
import { PROMO_PAIN_POINTS, PROMO_TRIAL_STEPS } from "@/lib/promo";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

const ABOUT_TITLE = "关于这个网站";
const ABOUT_DESCRIPTION =
  "EXERCISE 给刚开始练的人用：查清每块肌肉、每台器械怎么练、一天吃多少，再把每次训练的组次和重量记下来。免注册也能用，内容有出处，非医疗建议。";

export const metadata: Metadata = {
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  ...shareMetadata({
    title: `${ABOUT_TITLE} · EXERCISE`,
    description: ABOUT_DESCRIPTION,
    card: "promo",
    url: ROUTES.about,
  }),
};

/** 三张真实截图：/about 页面本身 + 素材包共用，拍自本地构建（见 scripts/shoot-about.mjs） */
const SHOTS = [
  {
    src: "/about/muscles.png",
    alt: "肌肉详情页：胸大肌的 3D 图谱与起止点、神经支配信息",
    title: "查肌肉：3D 图谱 + 起止点与神经支配",
    body: "点开一块肌肉，能转动看位置，也能读到它起于哪、止于哪、受什么神经支配、负责什么动作。",
    href: ROUTES.muscle("pectoralis-major"),
    cta: "打开胸大肌",
  },
  {
    src: "/about/journal.png",
    alt: "记一笔页面：选择动作、填写重量与次数、保存训练记录",
    title: "记训练：不用注册，填完就能存",
    body: "选动作、填重量和次数、保存。总容量按「重量 × 次数 × 组数」现算，数据先存在本机。",
    href: ROUTES.journalNew,
    cta: "去记一笔",
  },
  {
    src: "/about/progress.png",
    alt: "训练进度页：同一动作的历史记录并排对比，带个人纪录与趋势",
    title: "看进步：同一动作的历史排在一起",
    body: "个人纪录、训练量趋势、体重变化都从你自己记的组次算出来，不靠估算。",
    href: ROUTES.journalProgress,
    cta: "看训练进度",
  },
] as const;

/** 三个卖点（与 docs/35-persona.md 一致，每条都给出站内可点开验证的路径） */
const SELLING_POINTS = [
  {
    no: "01",
    title: "练之前先弄懂",
    body: "每块肌肉、每台器械、每个动作练哪里，都查得到。有出处的写清出处，没校对的会明说「待校对」，不编。",
    verify: "点开任意一块肌肉，看「关联动作」；再回器械库看一台器械的调节步骤。",
    href: ROUTES.muscles,
    cta: "从肌肉开始查",
  },
  {
    no: "02",
    title: "不用注册，打开就能记",
    body: "不登录也能记训练、体重和饮食，先存在这台设备上；登录后自动同步到云端，换设备也不丢。",
    verify: "打开「记一笔」，填一组保存，刷新页面它还在。",
    href: ROUTES.journalNew,
    cta: "免注册记一笔",
  },
  {
    no: "03",
    title: "记完看得见进步",
    body: "下周打开能看到本周和上周的对比、个人纪录、每个动作练了几次。数字全部来自你自己记的组次。",
    verify: "打开「进度」，看周报、纪录墙和同一动作的历史对比。",
    href: ROUTES.journalProgress,
    cta: "看训练进度",
  },
] as const;

/** 明确不做 / 不说的边界，避免把它误当成别的东西 */
const BOUNDARIES = [
  "不是课程 App：没有跟练视频、没有训练计划推荐、没有社区和关注。",
  "不是 AI 私教：不生成「专属计划」，只把查到的知识和你自己的记录摆在一起。",
  "不是医疗建议：内容仅供健身知识学习与训练参考，伤病请找医生或康复师。",
  "不编数据：没有「10 万人在用」，没有用户评价，数字都能在站内点开核对。",
] as const;

export default async function AboutPage() {
  const [muscles, equipment, exercises, foods, meals] = await Promise.all([
    listMuscles(),
    listEquipment(),
    listExercises(),
    listFoods(),
    listMealTemplates(),
  ]);
  const knowledgeTotal =
    muscles.length + equipment.length + exercises.length + foods.length + meals.length;

  return (
    <div className="flex flex-col gap-16 md:gap-24">
      {/* ── 开头：它是什么 ── */}
      <section aria-labelledby="about-title" className="relative">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-muted">
          About · 关于这个网站
        </p>
        <h1
          id="about-title"
          className="mt-4 max-w-3xl text-[clamp(32px,5.6vw,58px)] font-black leading-[1.05] tracking-[-0.03em]"
        >
          一个给健身新手的
          <br />
          「先查后练」工具<span className="text-accent">。</span>
        </h1>
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted">
          先查清肌肉、器械、动作和用餐，再把每一次训练记下来——下周回看，看得见自己的进步。
          <strong className="font-bold text-ink">不注册就能用</strong>，内容写清出处，不是医疗建议。
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href={ROUTES.journalNew}
            className="tap inline-flex items-center gap-2 border border-accent bg-accent px-5 py-3 text-[13px] font-bold text-[rgb(var(--accent-ink))] transition-colors hover:brightness-110"
          >
            免注册记一笔
            <span aria-hidden>→</span>
          </Link>
          <Link
            href={ROUTES.musclesAtlas}
            className="tap inline-flex items-center gap-2 border border-line-strong px-5 py-3 text-[13px] font-bold text-ink transition-colors hover:border-accent hover:text-accent"
          >
            逛 3D 肌肉图谱
          </Link>
          <Link
            href={ROUTES.promo}
            className="tap inline-flex items-center gap-1.5 px-2 py-3 text-[13px] font-bold text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
          >
            看更完整的宣传介绍
          </Link>
        </div>
        <dl className="mt-9 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
          {[
            [`${muscles.length}`, "块肌肉 · 3D 图谱"],
            [`${knowledgeTotal}`, "条知识条目"],
            [`${exercises.length}`, "个训练动作"],
            ["0", "登录门槛"],
          ].map(([value, label]) => (
            <div key={label} className="bg-bg px-4 py-4">
              <dt className="font-mono text-[26px] font-black leading-none">{value}</dt>
              <dd className="mt-1.5 text-[12px] text-muted">{label}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ── 问题：他昨天遇到了什么 ── */}
      <section aria-labelledby="about-problem-title">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
          01 / 问题
        </p>
        <h2
          id="about-problem-title"
          className="mt-3 max-w-2xl text-[clamp(24px,3.8vw,38px)] font-black leading-[1.12] tracking-[-0.02em]"
        >
          刚开始健身的人，卡住的地方都很具体。
        </h2>
        <div className="mt-7 grid gap-px bg-line sm:grid-cols-2">
          {PROMO_PAIN_POINTS.map((point) => (
            <article key={point.no} className="flex flex-col gap-2.5 bg-bg p-5 md:p-6">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[11px] font-bold text-accent">{point.no}</span>
                <h3 className="text-[18px] font-black leading-tight md:text-[20px]">
                  {point.title}
                </h3>
              </div>
              <p className="text-[13px] leading-relaxed text-muted">{point.symptom}</p>
              <p className="border-l-2 border-accent pl-3 text-[13px] leading-relaxed text-ink">
                {point.answer}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* ── 它是什么：三个卖点 ── */}
      <section aria-labelledby="about-what-title">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
          02 / 它是什么
        </p>
        <h2
          id="about-what-title"
          className="mt-3 max-w-2xl text-[clamp(24px,3.8vw,38px)] font-black leading-[1.12] tracking-[-0.02em]"
        >
          查得清 → 记得下 → 看得见。
        </h2>
        <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-muted">
          拆开就是三件事，每一件都能当场点开验证——不用信我们说的，点进去看。
        </p>
        <div className="mt-7 grid gap-px bg-line md:grid-cols-3">
          {SELLING_POINTS.map((point) => (
            <article key={point.no} className="flex flex-col bg-bg p-6 md:p-7">
              <span className="font-mono text-[30px] font-black leading-none text-line-strong">
                {point.no}
              </span>
              <h3 className="mt-3 text-[22px] font-black leading-tight">{point.title}</h3>
              <p className="mt-2.5 text-[13px] leading-relaxed text-muted">{point.body}</p>
              <p className="mt-4 border-t border-line pt-3 text-[12px] leading-relaxed text-ink">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
                  30 秒验证
                </span>
                <br />
                {point.verify}
              </p>
              <Link
                href={point.href}
                className="tap mt-auto inline-flex w-fit items-center gap-1.5 pt-4 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
              >
                {point.cta}
                <span aria-hidden>→</span>
              </Link>
            </article>
          ))}
        </div>

        <div className="mt-6 border-l-2 border-line-strong pl-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
            它不是什么
          </p>
          <ul className="mt-2.5 flex flex-col gap-1.5">
            {BOUNDARIES.map((line) => (
              <li key={line} className="text-[12px] leading-relaxed text-muted">
                — {line}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── 三张真实截图 ── */}
      <section aria-labelledby="about-shots-title">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
          03 / 真实截图
        </p>
        <h2
          id="about-shots-title"
          className="mt-3 max-w-2xl text-[clamp(24px,3.8vw,38px)] font-black leading-[1.12] tracking-[-0.02em]"
        >
          长这样。点开就能用。
        </h2>
        <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-muted">
          三张截图都拍自本站的真实页面，不是设计稿；下面的链接点进去就是同一页。
        </p>
        <div className="mt-7 flex flex-col gap-10">
          {SHOTS.map((shot, i) => (
            <figure key={shot.src} className="flex flex-col gap-4">
              <Link
                href={shot.href}
                className="group block overflow-hidden border border-line bg-surface transition-colors hover:border-accent/60"
              >
                <Image
                  src={shot.src}
                  alt={shot.alt}
                  width={1440}
                  height={900}
                  unoptimized
                  loading={i === 0 ? "eager" : "lazy"}
                  className="h-auto w-full"
                />
              </Link>
              <figcaption className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-2xl">
                  <p className="text-[15px] font-black">{shot.title}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted">{shot.body}</p>
                </div>
                <Link
                  href={shot.href}
                  className="tap inline-flex shrink-0 items-center gap-1.5 pt-1 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                >
                  {shot.cta}
                  <span aria-hidden>→</span>
                </Link>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ── 证据 ── */}
      <section aria-labelledby="about-proof-title">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
          04 / 证据
        </p>
        <h2
          id="about-proof-title"
          className="mt-3 max-w-2xl text-[clamp(24px,3.8vw,38px)] font-black leading-[1.12] tracking-[-0.02em]"
        >
          {knowledgeTotal} 条知识条目，{muscles.length} 块肌肉 3D，离线也能用。
        </h2>
        <div className="mt-7 grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              value: `${knowledgeTotal}`,
              label: "条知识条目",
              detail: `肌肉 ${muscles.length} + 器械 ${equipment.length} + 动作 ${exercises.length} + 食物 ${foods.length} + 餐食 ${meals.length}。`,
              href: ROUTES.muscles,
              cta: "去核对",
            },
            {
              value: `${muscles.length}`,
              label: "块肌肉 · 3D 图谱",
              detail: "每块都有起止点、神经支配、关节功能与 3D 定位；没校对的写明「待校对」。",
              href: ROUTES.musclesAtlas,
              cta: "打开 3D 图谱",
            },
            {
              value: `${foods.length}`,
              label: "条食物 · 有出处",
              detail: "每条食物都可追溯到 USDA FoodData Central 条目，不是手拍的数字。",
              href: ROUTES.nutrition,
              cta: "看用餐",
            },
            {
              value: "离线",
              label: "可用 · 数据归你",
              detail: "PWA 可安装，断网仍能记训练；数据存在本机，随时导出 JSON / CSV。",
              href: ROUTES.journalData,
              cta: "看数据与备份",
            },
          ].map((item) => (
            <div key={item.label} className="flex flex-col bg-bg p-5 md:p-6">
              <p className="font-mono text-[34px] font-black leading-none">{item.value}</p>
              <p className="mt-2 text-[13px] font-bold">{item.label}</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{item.detail}</p>
              <Link
                href={item.href}
                className="tap mt-auto inline-flex w-fit items-center gap-1.5 pt-4 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
              >
                {item.cta}
                <span aria-hidden>→</span>
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-[12px] text-muted">
          <span>
            营养数据来源：
            <Link
              href={ROUTES.nutrition}
              className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent"
            >
              USDA FoodData Central
            </Link>
          </span>
          <span>
            全站内容仅供健身知识学习与训练参考，
            <Link
              href={ROUTES.disclaimer}
              className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent"
            >
              非医疗建议
            </Link>
            。
          </span>
        </div>
      </section>

      {/* ── 怎么开始 ── */}
      <section
        aria-labelledby="about-start-title"
        className="border border-line bg-surface/40 p-6 md:p-9"
      >
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
          05 / 怎么开始
        </p>
        <h2
          id="about-start-title"
          className="mt-3 max-w-2xl text-[clamp(24px,3.8vw,38px)] font-black leading-[1.12] tracking-[-0.02em]"
        >
          三步，不用注册，先走一遍。
        </h2>
        <ol className="mt-6 grid gap-px bg-line md:grid-cols-3">
          {PROMO_TRIAL_STEPS.map((step) => (
            <li key={step.no} className="flex flex-col bg-bg p-5 md:p-6">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-accent">
                STEP {step.no}
              </span>
              <h3 className="mt-2 text-[20px] font-black leading-tight">{step.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{step.body}</p>
              <Link
                href={step.href}
                className="tap mt-auto inline-flex w-fit items-center gap-1.5 pt-4 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
              >
                {step.cta}
                <span aria-hidden>→</span>
              </Link>
            </li>
          ))}
        </ol>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href={ROUTES.journalNew}
            className="tap inline-flex items-center gap-2 border border-accent bg-accent px-5 py-3 text-[13px] font-bold text-[rgb(var(--accent-ink))] transition-colors hover:brightness-110"
          >
            现在就记第一笔
            <span aria-hidden>→</span>
          </Link>
          <Link
            href={ROUTES.home}
            className="tap inline-flex items-center gap-2 border border-line-strong px-5 py-3 text-[13px] font-bold text-ink transition-colors hover:border-accent hover:text-accent"
          >
            回到首页
          </Link>
        </div>
      </section>
    </div>
  );
}
