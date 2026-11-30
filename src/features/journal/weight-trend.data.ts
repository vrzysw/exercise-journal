/**
 * 体重趋势的纯几何计算（不碰 DOM，不进 React）。
 *
 * 为什么要单独一层：折线的"取哪些点、纵轴怎么缩放、单个点怎么画"是四则运算，
 * 用单测就能锁死；而 SVG 属性对不对、字号够不够，只能靠 e2e 与截图。
 * 两层混在一起时，一个 `NaN` 坐标会让整张图空白，却没有任何测试报错。
 */

/** 可选的时间窗（天） */
export type TrendWindow = 7 | 30 | 90;

export const TREND_WINDOWS: readonly TrendWindow[] = [7, 30, 90];

/** 画布尺寸（viewBox 单位，不是像素；外层用 CSS 控制实际大小） */
export const TREND_WIDTH = 720;
export const TREND_HEIGHT = 200;

/** 内边距：左侧留给纵轴标签，底部留给日期 */
export const TREND_PAD = { left: 44, right: 14, top: 16, bottom: 30 } as const;

/** 只关心这两个字段，方便单测直接传字面量 */
export interface TrendInput {
  date: string;
  weightKg: number;
}

export interface TrendPoint {
  date: string;
  /** 这条折线画的数值（体重 kg、体脂 % 等都走这里） */
  value: number;
  /** 兼容旧调用：等于 `value`，只是历史上这个字段叫 weightKg */
  weightKg: number;
  x: number;
  y: number;
}

export interface TrendGeometry {
  window: TrendWindow;
  /** 窗口内、按日期升序的点（同日多条都在，位置会重叠） */
  points: readonly TrendPoint[];
  /** 折线路径；点数不足 2 时为空串 */
  path: string;
  /** 折线下方的填充路径；点数不足 2 时为 null */
  areaPath: string | null;
  yMin: number;
  yMax: number;
  /** 纵轴刻度：值 + 已经算好的画布 y（组件不再自己算一遍，否则两处数学会漂移） */
  yTicks: readonly { value: number; y: number }[];
  /** 绘图区边界，画网格线用 */
  plot: { left: number; right: number; top: number; bottom: number };
  xTicks: readonly { x: number; label: string; anchor: "start" | "middle" | "end" }[];
  count: number;
  /** 窗口内首尾差（kg）；点数不足 2 时为 null */
  deltaKg: number | null;
  empty: boolean;
  single: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` → UTC 零点毫秒；格式不对返回 null（不抛：一条坏日期不该让整页崩） */
export function isoDayMs(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(ms) ? ms : null;
}

/** 把 `YYYY-MM-DD` 平移 n 天，仍返回 `YYYY-MM-DD` */
export function shiftIsoDay(iso: string, days: number): string {
  const ms = isoDayMs(iso);
  if (ms == null) return iso;
  return new Date(ms + days * DAY_MS).toISOString().slice(0, 10);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * 把测量记录换算成一条可画的折线。
 *
 * 两个刻意的选择：
 *   1. **横轴按真实天数等距**，不是按"第几个点"——否则隔一周记一次和隔一天记一次画出来一样密。
 *   2. **纵轴两端各留 8% 余量**，且最小值下限不贴边：体重变化本身就几公斤，
 *      贴着边画会让人以为"我这周掉了 20 kg"。
 */
/** 画布尺寸。窄屏用小画布而不是把 720 宽的图缩下去——缩下去字就只有 4px 了。 */
export interface TrendSize {
  width: number;
  height: number;
  compact?: boolean;
}

export const TREND_SIZE: TrendSize = { width: TREND_WIDTH, height: TREND_HEIGHT };
export const TREND_SIZE_COMPACT: TrendSize = { width: 340, height: 190, compact: true };

export function buildTrend(
  metrics: readonly TrendInput[],
  window: TrendWindow,
  today: string,
  size: TrendSize = TREND_SIZE,
): TrendGeometry {
  return buildTrendSeries(
    metrics.map((m) => ({ date: m.date, value: m.weightKg })),
    window,
    today,
    size,
  );
}

/**
 * 通用版本：画任意一条「日期 → 数值」的线（docs/17 #19 用它画体脂）。
 *
 * 和 `buildTrend` 的区别只有一个：入参叫 `value` 而不是 `weightKg`。
 * 几何、留白、刻度、横轴刻法的口径完全共用——两张图如果各写一份，
 * 迟早在"纵轴留不留余量"这种细节上打架。
 */
export function buildTrendSeries(
  items: readonly { date: string; value: number }[],
  window: TrendWindow,
  today: string,
  size: TrendSize = TREND_SIZE,
): TrendGeometry {
  const todayMs = isoDayMs(today);
  const startMs = todayMs == null ? null : todayMs - (window - 1) * DAY_MS;

  const visible = items
    .map((m) => ({ ...m, ms: isoDayMs(m.date) }))
    .filter((m): m is { date: string; value: number; ms: number } => {
      if (m.ms == null) return false;
      if (!Number.isFinite(m.value)) return false;
      if (todayMs == null || startMs == null) return true;
      return m.ms >= startMs! && m.ms <= todayMs;
    })
    .sort((a, b) => (a.ms === b.ms ? a.date.localeCompare(b.date) : a.ms - b.ms));

  const pad = size.compact
    ? { left: 30, right: 8, top: 10, bottom: 20 }
    : { left: TREND_PAD.left, right: TREND_PAD.right, top: TREND_PAD.top, bottom: TREND_PAD.bottom };
  const plotLeft = pad.left;
  const plotRight = size.width - pad.right;
  const plotTop = pad.top;
  const plotBottom = size.height - pad.bottom;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const count = visible.length;

  if (count === 0) {
    return {
      window,
      points: [],
      path: "",
      areaPath: null,
      yMin: 0,
      yMax: 0,
      yTicks: [],
      plot: { left: plotLeft, right: plotRight, top: plotTop, bottom: plotBottom },
      xTicks: [],
      count: 0,
      deltaKg: null,
      empty: true,
      single: false,
    };
  }

  const weights = visible.map((v) => v.value);
  const rawMin = Math.min(...weights);
  const rawMax = Math.max(...weights);
  // 同一个体重记了多次：给一个 ±0.5kg 的假区间，否则除以 0 会得到 NaN 坐标
  const spanPad = rawMax - rawMin < 0.2 ? 0.5 : (rawMax - rawMin) * 0.08;
  const yMin = round1(rawMin - spanPad);
  const yMax = round1(rawMax + spanPad);
  const ySpan = yMax - yMin || 1;

  const xOf = (ms: number) => {
    if (todayMs == null || startMs == null || plotW <= 0) return plotLeft;
    const ratio = (ms - startMs) / ((todayMs - startMs) || 1);
    return plotLeft + Math.min(1, Math.max(0, ratio)) * plotW;
  };
  const yOf = (kg: number) => plotBottom - ((kg - yMin) / ySpan) * plotH;

  const points: TrendPoint[] = visible.map((v) => ({
    date: v.date,
    value: v.value,
    weightKg: v.value,
    x: round1(xOf(v.ms)),
    y: round1(yOf(v.value)),
  }));

  const path = points.length >= 2 ? points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ") : "";
  const areaPath =
    points.length >= 2
      ? `${path} L${points[points.length - 1].x},${plotBottom} L${points[0].x},${plotBottom} Z`
      : null;

  const yTicks = [yMax, round1((yMax + yMin) / 2), yMin].map((value) => ({
    value,
    y: round1(yOf(value)),
  }));

  // 横轴只标首、中、尾三个日期，避免 90 天窗口里挤成一片；窄屏只标首尾
  const xTickMs =
    todayMs == null || startMs == null
      ? []
      : size.compact
        ? [startMs, todayMs]
        : [startMs, (startMs + todayMs) / 2, todayMs];
  const xTicks = xTickMs.map((ms, i) => ({
    x: round1(xOf(ms)),
    label: new Date(ms).toISOString().slice(5, 10).replace("-", "/"),
    // 首尾两端的日期文字会超出绘图区：首标左对齐、尾标右对齐，避免被裁掉最后一个字符
    anchor: (i === 0 ? "start" : i === xTickMs.length - 1 ? "end" : "middle") as
      | "start"
      | "middle"
      | "end",
  }));

  return {
    window,
    points,
    path,
    areaPath,
    yMin,
    yMax,
    yTicks,
    plot: { left: plotLeft, right: plotRight, top: plotTop, bottom: plotBottom },
    xTicks,
    count,
    deltaKg: count >= 2 ? round1(points[points.length - 1].value - points[0].value) : null,
    empty: false,
    single: count === 1,
  };
}
