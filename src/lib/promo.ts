/**
 * 宣传落地页 `/promo` 的文案、试验开关与纯函数（M12-7 / M12-8）。
 *
 * 为什么把开关放在这里：M12-8 的每个互动试验都要能**单独撤掉**——
 * 改这里一个 `false` 即可让对应组件退回静态内容，不用回滚整页。
 * 试验结论记在 docs/38-phase4-issues.md。
 */

/** 互动试验开关（2026-12-14 首次上线全部打开；不好就单独关掉） */
export const PROMO_EXPERIMENTS = {
  /** 滚动进入视口时的淡入上浮（只影响观感，不遮蔽内容：无 JS / 减弱动效时直接可见） */
  scrollReveal: true,
  /** 「先查后练」三标签切换演示 */
  flowTabs: true,
  /** 「记一笔」容量滑杆演示 */
  volumeDemo: true,
} as const;

export type PromoExperiment = keyof typeof PROMO_EXPERIMENTS;

/** 容量演示的滑杆边界（与日志页「次数 × 重量」的口径一致） */
export const VOLUME_LIMITS = {
  weight: { min: 20, max: 200, step: 2.5, default: 60, unit: "kg" },
  reps: { min: 1, max: 20, step: 1, default: 8, unit: "次" },
  sets: { min: 1, max: 8, step: 1, default: 3, unit: "组" },
} as const;

/** 训练容量 = 重量 × 次数 × 组数；日志页的「总容量」同样按这个式子现算 */
export function calcVolume(weightKg: number, reps: number, sets: number): number {
  return Math.round(weightKg * reps * sets);
}

/** 容量条的视觉刻度上限：200 kg × 20 次 × 8 组。只用于进度条宽度，不是「建议量」 */
export const VOLUME_VISUAL_MAX = calcVolume(
  VOLUME_LIMITS.weight.max,
  VOLUME_LIMITS.reps.max,
  VOLUME_LIMITS.sets.max,
);

export interface PromoPainPoint {
  no: string;
  title: string;
  symptom: string;
  /** 站内真实的解法（带可点开验证的路径） */
  answer: string;
  href: string;
  cta: string;
}

/** 四条痛点：全部来自 docs/35-persona.md，每条都能在站内点开验证 */
export const PROMO_PAIN_POINTS: readonly PromoPainPoint[] = [
  {
    no: "01",
    title: "这台器械练的是哪？",
    symptom: "站在器械前只认得名字，不知道它练哪块肌肉，也不知道该换哪台。",
    answer: "器械库按阻力类型与目标肌群双向检索，每台都写清练哪、怎么调、要注意什么。",
    href: "/equipment",
    cta: "查器械",
  },
  {
    no: "02",
    title: "怕动作做错。",
    symptom: "视频看了不少，到了健身房还是不确定发力在哪、哪些是最常见的错误。",
    answer: "120 个动作按动作模式与运动平面整理，写清要点、关联肌群与器械，还能在 3D 图谱里对照。",
    href: "/exercises",
    cta: "查动作",
  },
  {
    no: "03",
    title: "记不住练了什么。",
    symptom: "练完就忘；记在备忘录里，过两周翻回去也看不出当时到底练了多少。",
    answer: "选动作、填重量次数、保存——三步留下一条训练记录，总容量自动算好。",
    href: "/journal/new",
    cta: "记一笔",
  },
  {
    no: "04",
    title: "看不到自己的进步。",
    symptom: "体重、围度、训练重量各记各的，想知道有没有变强，得自己拿计算器比。",
    answer: "进度页把同一动作的历史并排比，体重、体脂与训练量都画成趋势，涨没涨一眼看见。",
    href: "/journal/progress",
    cta: "看进度",
  },
];

export interface PromoStep {
  no: string;
  title: string;
  body: string;
  href: string;
  cta: string;
}

/** 免注册试用三步（不登录也能走完） */
export const PROMO_TRIAL_STEPS: readonly PromoStep[] = [
  {
    no: "01",
    title: "选动作",
    body: "从 120 个动作里挑今天练的那个，搜索或按动作模式找都行。",
    href: "/exercises",
    cta: "先看动作库",
  },
  {
    no: "02",
    title: "记一组",
    body: "填重量和次数，默认一组也能保存；总容量按「次数 × 重量」现算。",
    href: "/journal/new",
    cta: "直接记一笔",
  },
  {
    no: "03",
    title: "看进度",
    body: "保存后自动进列表；进度页把同一动作的历史排在一起，练没练、涨没涨一目了然。",
    href: "/journal/progress",
    cta: "看训练进度",
  },
];

/** 介绍页/宣传页复用的硬证据（数字由服务端按 repository 真实条数现算） */
export interface PromoEvidence {
  value: string;
  label: string;
  detail: string;
  href?: string;
  cta?: string;
}
