import type { Metadata } from "next";
import { Fragment, type CSSProperties } from "react";
import Link from "next/link";
import "./promo.css";
import { FlowTabs, type FlowTab } from "@/components/promo/FlowTabs";
import { PromoMotion } from "@/components/promo/PromoMotion";
import { VolumeDemo } from "@/components/promo/VolumeDemo";
import {
  listEquipment,
  listExercises,
  listFoods,
  listMealTemplates,
  listMuscles,
} from "@/data/repositories";
import {
  EQUIPMENT_FORM_LABELS,
  MOVEMENT_PATTERN_LABELS,
  MOVEMENT_PLANE_LABELS,
  MUSCLE_GROUPS,
  RESISTANCE_TYPE_LABELS,
} from "@/domain";
import {
  PROMO_EXPERIMENTS,
  PROMO_PAIN_POINTS,
  PROMO_TRIAL_STEPS,
  type PromoEvidence,
} from "@/lib/promo";
import { ROUTES } from "@/lib/routes";
import { shareMetadata } from "@/lib/seo";

const PROMO_TITLE = "先读懂身体，再动。— 为什么做这个网站";
const PROMO_DESCRIPTION =
  "不是又一个健身 App：60 块肌肉 3D 图谱、40 台器械调节、120 个动作要点、220 条食物与餐食组合，还有免注册就能记的训练日志。";

export const metadata: Metadata = {
  title: PROMO_TITLE,
  description: PROMO_DESCRIPTION,
  ...shareMetadata({
    title: `${PROMO_TITLE} · EXERCISE`,
    description: PROMO_DESCRIPTION,
    card: "promo",
    url: ROUTES.promo,
  }),
};

const TICKER_ITEMS = [
  "先查后练",
  "60 块肌肉 · 3D 图谱",
  "40 台器械 · 调节步骤",
  "120 个动作 · 要点与安全",
  "USDA 食物数据",
  "训练容量现算",
  "免注册就能记",
  "断网也能用",
  "数据随时导出",
] as const;

export default async function PromoPage() {
  // M12-8 试验 ① 的开关：关闭时退化为纯静态内容，不挂 IntersectionObserver
  const MotionShell = PROMO_EXPERIMENTS.scrollReveal ? PromoMotion : Fragment;

  const [muscles, equipment, exercises, foods, meals] = await Promise.all([
    listMuscles(),
    listEquipment(),
    listExercises(),
    listFoods(),
    listMealTemplates(),
  ]);

  const knowledgeTotal =
    muscles.length + equipment.length + exercises.length + foods.length + meals.length;
  const muscleById = new Map(muscles.map((m) => [m.id, m.nameZh]));
  const equipmentById = new Map(equipment.map((e) => [e.id, e.nameZh]));

  // 「先查后练」三标签用的都是站内真实条目，点进去能对上
  const chest = muscles.find((m) => m.slug === "pectoralis-major");
  const lat = equipment.find((e) => e.slug === "lat-pulldown");
  const squat = exercises.find((e) => e.slug === "back-squat");

  const flowTabs: FlowTab[] = [];
  if (chest) {
    flowTabs.push({
      id: "muscle",
      label: "查肌肉",
      en: "Anatomy",
      heading: "点开一块肌肉，能看到什么",
      desc: `以「${chest.nameZh}」为例。${chest.functions[0] ?? ""}；3D 图谱里能转动看位置，文字页写清起止点与神经支配。`,
      exampleName: chest.nameZh,
      exampleEn: chest.nameEn,
      meta: [
        { label: "起止点", value: `起于${chest.origin}；止于${chest.insertion}` },
        { label: "神经支配", value: chest.innervation ?? "待校对（暂未收录）" },
        { label: "主要功能", value: chest.functions.join("；") },
      ],
      points: [
        "3D 图谱里高亮定位，拖动旋转看它和相邻肌肉的位置关系",
        "按身体部位、肌群、浅层 / 深层与关节动作交叉检索",
        "重点条目写明参考出处；没校对的会明说「待校对」",
      ],
      href: ROUTES.muscle(chest.slug),
      cta: `看${chest.nameZh}的完整条目`,
    });
  }
  if (lat) {
    flowTabs.push({
      id: "equipment",
      label: "查器械",
      en: "Equipment",
      heading: "点开一台器械，能看到什么",
      desc: `以「${lat.nameZh}」为例。它练哪几块肌肉、怎么调座椅与腿垫、哪些动作别做，一页写清。`,
      exampleName: lat.nameZh,
      exampleEn: lat.nameEn,
      meta: [
        {
          label: "阻力类型",
          value: `${RESISTANCE_TYPE_LABELS[lat.resistanceType]} · ${EQUIPMENT_FORM_LABELS[lat.form]}；目标肌群：${lat.targetMuscleIds
            .map((id) => muscleById.get(id) ?? id)
            .join("、")}`,
        },
        { label: "怎么调", value: lat.setup.join("；") },
        { label: "安全注意", value: lat.safetyNotes.join("；") },
      ],
      points: [
        "按目标肌群反查器械：想练背，先看哪几台能用",
        "每台都写清调节步骤与最常见的安全问题",
        "列出替代器械：这台被占了，换哪台接着练",
      ],
      href: ROUTES.equipmentItem(lat.slug),
      cta: `看${lat.nameZh}的完整条目`,
    });
  }
  if (squat) {
    const primary = squat.primaryMuscleIds.map((id) => muscleById.get(id) ?? id).join("、");
    const secondary = squat.secondaryMuscleIds.map((id) => muscleById.get(id) ?? id).join("、");
    const gear = squat.equipmentIds.map((id) => equipmentById.get(id) ?? id).join("、");
    flowTabs.push({
      id: "exercise",
      label: "查动作",
      en: "Exercises",
      heading: "点开一个动作，能看到什么",
      desc: `以「${squat.nameZh}」为例。动作要点分步写，发力肌群与所需器械都标出来，照着做心里有底。`,
      exampleName: squat.nameZh,
      exampleEn: squat.nameEn,
      meta: [
        {
          label: "动作模式",
          value: `${MOVEMENT_PATTERN_LABELS[squat.pattern]} · ${MOVEMENT_PLANE_LABELS[squat.plane]} · ${
            squat.isCompound ? "复合动作" : "单关节动作"
          }`,
        },
        {
          label: "发力肌群",
          value: `主要：${primary}${secondary ? `；次要：${secondary}` : ""}`,
        },
        { label: "需要器械", value: gear },
      ],
      points: [
        "动作要点分步写清楚，安全注意单独列",
        "每个动作绑定主要 / 次要肌群，可以反过来从肌肉找动作",
        "动作库按动作模式与运动平面筛选，不靠记名字",
      ],
      href: ROUTES.exercise(squat.slug),
      cta: `看${squat.nameZh}的完整条目`,
    });
  }

  const evidence: PromoEvidence[] = [
    {
      value: `${muscles.length}`,
      label: "块肌肉 · 可旋转 3D 图谱",
      detail: "起止点、神经支配、关节功能，和 3D 定位互相跳转。",
      href: ROUTES.musclesAtlas,
      cta: "打开 3D 图谱",
    },
    {
      value: `${equipment.length}`,
      label: "台器械 · 怎么调、练哪里",
      detail: "按阻力类型与目标肌群双向查找，含调节步骤、安全注意与替代器械。",
      href: ROUTES.equipment,
      cta: "查器械库",
    },
    {
      value: `${exercises.length}`,
      label: "个动作 · 模式 × 平面",
      detail: "要点分步、安全注意单列，关联肌群与所需器械一并给出。",
      href: ROUTES.exercises,
      cta: "查动作库",
    },
    {
      value: `${foods.length + meals.length}`,
      label: "条食物与餐食组合",
      detail: `每 100g 宏量营养有出处；${meals.length} 组餐食按餐次排好，高蛋白、素食都能筛。`,
      href: ROUTES.nutrition,
      cta: "看用餐",
    },
    {
      value: `${knowledgeTotal}`,
      label: "条知识条目合计",
      detail: "口径写清楚：肌肉 + 器械 + 动作 + 食物 + 餐食，数字和首页统计栏是同一份。",
    },
    {
      value: "0",
      label: "登录门槛 · 免注册可用",
      detail: "不注册就能查库、记训练、看进度；登录只是云端同步的可选项。",
      href: ROUTES.journalNew,
      cta: "免注册记一笔",
    },
  ];

  return (
    <div className="promo-page -mx-5 -mb-28 -mt-9 md:-mb-16" data-promo-page>
      <MotionShell>
        {/* ── 首屏：深色舞台 + 巨型标题 ── */}
        <section className="promo-hero" aria-labelledby="promo-hero-title">
          <div className="promo-grid" aria-hidden="true" />
          <div className="promo-glow promo-glow--a" aria-hidden="true" />
          <div className="promo-glow promo-glow--b" aria-hidden="true" />
          <div className="promo-orb" aria-hidden="true" />

          <div className="relative mx-auto w-full max-w-[1080px] px-5 pb-16 pt-10 md:px-10 md:pb-24 md:pt-16">
            <div className="promo-watermark hidden select-none md:block" aria-hidden="true">
              EXERCISE
            </div>

            <div className="promo-rise promo-d1 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-ink">
                <span aria-hidden className="block h-2.5 w-2.5 bg-accent" />
                EXERCISE
              </span>
              <span aria-hidden className="h-px w-8 bg-line-strong" />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
                健身知识库 · 先查后练
              </span>
              <span className="ml-auto hidden items-center gap-2 border border-line px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted sm:inline-flex">
                <span aria-hidden className="block h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                免注册 · 手机可用
              </span>
            </div>

            <h1
              id="promo-hero-title"
              className="promo-rise promo-d2 promo-title-glow mt-8 text-[clamp(54px,11.5vw,136px)] font-black leading-[0.94] tracking-[-0.04em]"
            >
              先读懂身体，
              <br />
              再动<span className="text-accent">。</span>
            </h1>

            <div className="promo-rise promo-d3 mt-7 max-w-2xl">
              <p className="text-[clamp(18px,2.6vw,26px)] font-bold leading-snug text-ink">
                给健身新手的「先查后练」工具。
              </p>
              <p className="mt-3 text-[14px] leading-relaxed text-muted md:text-[15px]">
                查得到出处，也记得下每一次训练。肌肉、器械、动作、用餐与日志放在一起——
                把「为什么练、怎么练、练了多久」串成一条线，而不是散在收藏夹里的几十个视频。
              </p>
            </div>

            <div className="promo-rise promo-d4 mt-9 flex flex-wrap items-center gap-3">
              <Link
                href={ROUTES.journalNew}
                className="promo-cta-glow tap inline-flex items-center gap-2 bg-accent px-6 py-3.5 text-[14px] font-black text-[rgb(var(--accent-ink))] transition-[filter] hover:brightness-110"
              >
                马上记一笔
                <span aria-hidden>→</span>
              </Link>
              <Link
                href={ROUTES.musclesAtlas}
                className="tap inline-flex items-center gap-2 border border-line-strong px-6 py-3.5 text-[14px] font-bold text-ink transition-colors hover:border-accent hover:text-accent"
              >
                逛 3D 肌肉图谱
              </Link>
              <Link
                href={ROUTES.about}
                className="tap inline-flex items-center gap-1.5 px-2 py-3 text-[13px] font-bold text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
              >
                这个网站是什么？
              </Link>
            </div>

            <dl className="promo-rise promo-d5 mt-12 grid max-w-3xl grid-cols-2 gap-px bg-line sm:grid-cols-4">
              {[
                [`${muscles.length}`, "块肌肉 · 3D 图谱", "可旋转定位"],
                [`${knowledgeTotal}`, "条知识条目", "均有出处口径"],
                [`${exercises.length}`, "个训练动作", "模式 × 平面"],
                ["0", "登录门槛", "免注册直接记"],
              ].map(([value, label, hint]) => (
                <div key={label} className="bg-[#0b0a09] px-4 py-4">
                  <dt className="font-mono text-[26px] font-black leading-none text-ink">
                    {value}
                  </dt>
                  <dd className="mt-2">
                    <span className="block text-[12px] font-bold text-ink">{label}</span>
                    <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                      {hint}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-10 flex items-center gap-3 text-muted">
              <span className="promo-bounce inline-block font-mono text-[16px]" aria-hidden="true">
                ↓
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.2em]">
                往下看：为什么做它、能做什么、怎么开始
              </span>
            </div>
          </div>
        </section>

        {/* ── 跑马灯：纯装饰，读屏跳过 ── */}
        <div
          className="promo-ticker overflow-hidden border-y border-line bg-[#0b0a09] py-3.5"
          aria-hidden="true"
        >
          <div className="promo-marquee">
            {[0, 1].map((group) => (
              <div key={group} className="promo-marquee-group">
                {TICKER_ITEMS.map((item) => (
                  <span key={item} className="flex items-center gap-8 whitespace-nowrap">
                    <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-muted">
                      {item}
                    </span>
                    <span className="text-[10px] text-accent">✦</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ── 01 为什么做这个网站：四条痛点 ── */}
        <section
          id="why"
          aria-labelledby="promo-why-title"
          className="mx-auto w-full max-w-[1080px] px-5 py-16 md:px-10 md:py-24"
        >
          <div className="flex flex-wrap items-end justify-between gap-4" data-reveal>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-accent">
                01 / Problem
              </p>
              <h2
                id="promo-why-title"
                className="mt-3 max-w-2xl text-[clamp(28px,4.6vw,46px)] font-black leading-[1.08] tracking-[-0.02em]"
              >
                新手卡住的地方，
                <br />
                往往不是懒。
              </h2>
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-muted">
              信息散在短视频、帖子和朋友的只言片语里：不知道该信谁，也不知道练完该记什么。
              我们把这四件事各做成了一个能查、能记、能回看的地方。
            </p>
          </div>

          <div className="mt-10 grid gap-px bg-line md:grid-cols-2">
            {PROMO_PAIN_POINTS.map((point, i) => (
              <article
                key={point.no}
                data-reveal
                style={{ "--reveal-delay": `${i * 90}ms` } as CSSProperties}
                className="group flex flex-col gap-3 bg-[#0b0a09] p-6 transition-colors duration-300 hover:bg-surface md:p-8"
              >
                <div className="flex items-start justify-between gap-4">
                  <span className="font-mono text-[34px] font-black leading-none text-line-strong transition-colors duration-300 group-hover:text-accent">
                    {point.no}
                  </span>
                  <span
                    aria-hidden="true"
                    className="mt-2 h-px flex-1 bg-line transition-colors duration-300 group-hover:bg-accent/60"
                  />
                </div>
                <h3 className="text-[22px] font-black leading-tight md:text-[26px]">
                  {point.title}
                </h3>
                <p className="text-[13px] leading-relaxed text-muted">{point.symptom}</p>
                <p className="mt-1 border-l-2 border-accent pl-3 text-[13px] leading-relaxed text-ink">
                  {point.answer}
                </p>
                <Link
                  href={point.href}
                  className="tap mt-auto inline-flex w-fit items-center gap-2 pt-3 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 transition-colors hover:decoration-accent"
                >
                  {point.cta}
                  <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5">
                    →
                  </span>
                </Link>
              </article>
            ))}
          </div>
        </section>

        {/* ── 02 先查后练：三标签交互演示（M12-8 试验 ②） ── */}
        <section
          id="flow"
          aria-labelledby="promo-flow-title"
          className="border-y border-line bg-surface/30"
        >
          <div className="mx-auto w-full max-w-[1080px] px-5 py-16 md:px-10 md:py-24">
            <div className="max-w-2xl" data-reveal>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-accent">
                02 / Look it up
              </p>
              <h2
                id="promo-flow-title"
                className="mt-3 text-[clamp(28px,4.6vw,46px)] font-black leading-[1.08] tracking-[-0.02em]"
              >
                先查，再练。
                <br />
                下面三个标签，都是真的。
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-muted">
                切一标签，看一条站内真实条目长什么样：肌肉、器械、动作各取一条。
                每一条都能点进去看完整页面，不是做给宣传页看的假数据。
              </p>
            </div>

            <div className="mt-9" data-reveal>
              {PROMO_EXPERIMENTS.flowTabs && flowTabs.length > 0 ? (
                <FlowTabs tabs={flowTabs} />
              ) : (
                <ul className="grid gap-px bg-line md:grid-cols-3">
                  {flowTabs.map((tab) => (
                    <li key={tab.id} className="bg-[#0b0a09] p-6">
                      <h3 className="text-[20px] font-black">{tab.exampleName}</h3>
                      <p className="mt-2 text-[13px] leading-relaxed text-muted">{tab.desc}</p>
                      <Link
                        href={tab.href}
                        className="mt-4 inline-flex text-[12px] font-bold text-accent underline underline-offset-4"
                      >
                        {tab.cta} →
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* ── 03 算算练了多少：容量滑杆（M12-8 试验 ③） ── */}
        <section
          id="volume"
          aria-labelledby="promo-volume-title"
          className="mx-auto w-full max-w-[1080px] px-5 py-16 md:px-10 md:py-24"
        >
          <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-center">
            <div data-reveal>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-accent">
                03 / Count it
              </p>
              <h2
                id="promo-volume-title"
                className="mt-3 text-[clamp(28px,4.6vw,46px)] font-black leading-[1.08] tracking-[-0.02em]"
              >
                今天到底练了多少？
                <br />
                别靠感觉，算一下。
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-muted">
                训练容量 = 重量 × 次数 × 组数。日志页每次保存都会按这个式子现算「总容量」，
                进度页再把每次训练排在一起。下面这条滑杆用的是同一套算法——
                拖一拖，先对自己的量有个感觉。
              </p>
              <ul className="mt-6 flex flex-col gap-2.5">
                {[
                  "重量、次数、组数都记住，下次才知道该加还是该稳",
                  "进度页把同一动作的历史并排比，涨没涨一眼看见",
                  "体重、体脂也画成趋势，不用自己拿计算器对",
                ].map((item) => (
                  <li key={item} className="flex gap-2.5 text-[13px] leading-relaxed text-ink">
                    <span aria-hidden className="mt-[7px] block h-1.5 w-1.5 shrink-0 bg-accent" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div data-reveal style={{ "--reveal-delay": "120ms" } as CSSProperties}>
              {PROMO_EXPERIMENTS.volumeDemo ? (
                <VolumeDemo />
              ) : (
                <div className="border border-line bg-surface/40 p-6">
                  <p className="text-[13px] leading-relaxed text-muted">
                    容量 = 重量 × 次数 × 组数。在
                    <Link href={ROUTES.journalNew} className="mx-1 text-accent underline underline-offset-4">
                      记一笔
                    </Link>
                    页填完保存，总容量会自动算好。
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ── 04 免注册试用：三步 ── */}
        <section
          id="trial"
          aria-labelledby="promo-trial-title"
          className="border-y border-line bg-surface/30"
        >
          <div className="mx-auto w-full max-w-[1080px] px-5 py-16 md:px-10 md:py-24">
            <div className="max-w-2xl" data-reveal>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-accent">
                04 / Try it
              </p>
              <h2
                id="promo-trial-title"
                className="mt-3 text-[clamp(28px,4.6vw,46px)] font-black leading-[1.08] tracking-[-0.02em]"
              >
                三步，不用注册，
                <br />
                先走一遍。
              </h2>
              <p className="mt-4 text-[14px] leading-relaxed text-muted">
                没有注册墙，没有「先登录再体验」。数据先存在你这台设备上；
                想换设备或换浏览器，再登录同步到云端，也可以随时导出 CSV / JSON。
              </p>
            </div>

            <ol className="mt-10 grid gap-px bg-line md:grid-cols-3">
              {PROMO_TRIAL_STEPS.map((step, i) => (
                <li
                  key={step.no}
                  data-reveal
                  style={{ "--reveal-delay": `${i * 90}ms` } as CSSProperties}
                  className="flex flex-col bg-[#0b0a09] p-6 md:p-8"
                >
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-accent">
                    STEP {step.no}
                  </span>
                  <h3 className="mt-3 text-[24px] font-black leading-tight">{step.title}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">{step.body}</p>
                  <Link
                    href={step.href}
                    className="tap mt-auto inline-flex w-fit items-center gap-2 pt-5 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 transition-colors hover:decoration-accent"
                  >
                    {step.cta}
                    <span aria-hidden>→</span>
                  </Link>
                </li>
              ))}
            </ol>

            <div
              className="mt-8 flex flex-wrap items-center gap-4 border border-line bg-[#0b0a09] p-5 md:px-7"
              data-reveal
            >
              <p className="text-[13px] leading-relaxed text-muted">
                现在就试：不用填邮箱、不用绑手机，记完一条就能在进度页看到它。
              </p>
              <Link
                href={ROUTES.journalNew}
                className="promo-cta-glow tap ml-auto inline-flex shrink-0 items-center gap-2 bg-accent px-5 py-3 text-[13px] font-black text-[rgb(var(--accent-ink))] transition-[filter] hover:brightness-110"
              >
                免注册记第一笔
                <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        </section>

        {/* ── 05 不是空壳：真实数据硬证据 ── */}
        <section
          id="truth"
          aria-labelledby="promo-truth-title"
          className="mx-auto w-full max-w-[1080px] px-5 py-16 md:px-10 md:py-24"
        >
          <div className="flex flex-wrap items-end justify-between gap-4" data-reveal>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-accent">
                05 / Receipts
              </p>
              <h2
                id="promo-truth-title"
                className="mt-3 max-w-2xl text-[clamp(28px,4.6vw,46px)] font-black leading-[1.08] tracking-[-0.02em]"
              >
                不是空壳。
                <br />
                数字打开就能核。
              </h2>
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-muted">
              这些数字不是宣传口径，是页面里真实能点开的条目数；数据涨了，
              首页统计栏会被单测逼着一起改。
            </p>
          </div>

          <dl className="mt-10 grid gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
            {evidence.map((item, i) => (
              <div
                key={item.label}
                data-reveal
                style={{ "--reveal-delay": `${(i % 3) * 80}ms` } as CSSProperties}
                className="flex flex-col bg-[#0b0a09] p-6 md:p-7"
              >
                <dt className="font-mono text-[clamp(34px,4.4vw,52px)] font-black leading-none text-ink">
                  {item.value}
                </dt>
                <dd className="mt-2 flex flex-1 flex-col">
                  <span className="text-[14px] font-bold text-ink">{item.label}</span>
                  <span className="mt-1.5 text-[12px] leading-relaxed text-muted">
                    {item.detail}
                  </span>
                  {item.href && item.cta ? (
                    <Link
                      href={item.href}
                      className="tap mt-auto inline-flex w-fit items-center gap-1.5 pt-4 text-[12px] font-bold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                    >
                      {item.cta}
                      <span aria-hidden>→</span>
                    </Link>
                  ) : null}
                </dd>
              </div>
            ))}
          </dl>

          <p className="mt-6 text-[11px] leading-relaxed text-muted" data-reveal>
            注：{MUSCLE_GROUPS.length} 大肌群与部位、阻力类型等分类口径，以及食物营养的来源，
            都在对应页面上写明；全站内容仅供健身知识学习与训练参考，
            <Link href={ROUTES.disclaimer} className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-accent">
              非医疗建议
            </Link>
            。
          </p>
        </section>

        {/* ── 收尾 CTA ── */}
        <section aria-labelledby="promo-end-title" className="relative overflow-hidden border-t border-line">
          <div className="promo-grid" aria-hidden="true" />
          <div className="promo-glow promo-glow--a" aria-hidden="true" />
          <div className="relative mx-auto w-full max-w-[1080px] px-5 py-16 text-center md:px-10 md:py-24">
            <p
              className="font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-accent"
              data-reveal
            >
              Start now
            </p>
            <h2
              id="promo-end-title"
              className="promo-title-glow mx-auto mt-4 max-w-3xl text-[clamp(40px,8vw,92px)] font-black leading-[0.98] tracking-[-0.035em]"
              data-reveal
            >
              先读懂身体，
              <br />
              再动<span className="text-accent">。</span>
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-[14px] leading-relaxed text-muted" data-reveal>
              查一次肌肉，记一笔训练，看一眼进度。从今天开始，把「先查后练」变成习惯。
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3" data-reveal>
              <Link
                href={ROUTES.journalNew}
                className="promo-cta-glow tap inline-flex items-center gap-2 bg-accent px-7 py-4 text-[14px] font-black text-[rgb(var(--accent-ink))] transition-[filter] hover:brightness-110"
              >
                免注册记一笔
                <span aria-hidden>→</span>
              </Link>
              <Link
                href={ROUTES.muscles}
                className="tap inline-flex items-center gap-2 border border-line-strong px-7 py-4 text-[14px] font-bold text-ink transition-colors hover:border-accent hover:text-accent"
              >
                从肌肉开始查
              </Link>
            </div>
            <p className="mt-7 font-mono text-[10px] uppercase tracking-[0.18em] text-muted" data-reveal>
              <Link href={ROUTES.about} className="underline decoration-line-strong underline-offset-4 hover:text-ink">
                关于这个网站
              </Link>
              <span aria-hidden className="mx-2 text-line-strong">
                /
              </span>
              <Link href={ROUTES.home} className="underline decoration-line-strong underline-offset-4 hover:text-ink">
                回到首页
              </Link>
              <span aria-hidden className="mx-2 text-line-strong">
                /
              </span>
              <Link href={ROUTES.disclaimer} className="underline decoration-line-strong underline-offset-4 hover:text-ink">
                免责声明
              </Link>
            </p>
          </div>
        </section>
      </MotionShell>
    </div>
  );
}
