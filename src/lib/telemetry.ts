/**
 * 遥测探针内核（阶段三 M5-1）。
 *
 * 为什么自己写、不直接上 SDK：
 *   · 首屏共享 JS 只允许 115 kB（现在约 101 kB），任何「一装就 +30 kB」的 SDK 都得先算账；
 *   · 诊断页要在**断网**时也能看（云端数据层出问题的时候，恰恰没网）；
 *   · 阶段二最疼的两类问题——「某次写入到底慢在客户端还是慢在数据库」「报错只剩一句
 *     [object Object]」——需要的不是产品分析，而是一张按 label 聚合的耗时表。
 *
 * 三条铁律：
 *   1. 这个文件**永不抛错**。埋点把自己炸了，比不埋还糟；
 *   2. 只留在内存（刷新即清）。不写 localStorage：日志属于现场，不属于用户数据，
 *      也不该在「删除我的全部记录」之后还残留；
 *   3. 不依赖 React、不碰 window。SSR 里 import 它也只会在服务端内存里记几笔。
 *
 * 关掉：构建时设 `NEXT_PUBLIC_TELEMETRY=off`，所有函数退化成直接调用（零缓冲、零通知）。
 */

export type SpanKind = "read" | "write" | "auth" | "sync" | "transfer" | "ui";

/** 超过这个毫秒数就标慢。数值来自 docs/27 §4.5：读 800 / 写 1500 / 鉴权 1000。 */
export const SLOW_THRESHOLDS_MS: Record<SpanKind, number> = {
  read: 800,
  write: 1500,
  auth: 1000,
  sync: 1500,
  transfer: 5000,
  ui: 4000,
};

export const MAX_SPANS = 200;
export const MAX_ERRORS = 50;
/** 同一个 label + 同一句话，10 秒内只记一条（计数 +1），避免一次重试刷满错误表。 */
export const ERROR_DEDUPE_MS = 10_000;
/** 诊断页要跨页看到读数：每个标签页留一份（sessionStorage），关标签即没。 */
const STORAGE_KEY = "exercise.telemetry.v1";
const PERSIST_DELAY_MS = 250;
const STACK_LIMIT = 2000;

export interface Span {
  seq: number;
  kind: SpanKind;
  label: string;
  ms: number;
  ok: boolean;
  rows?: number;
  slow: boolean;
  /** 时间戳（ms），不是耗时；诊断页显示「几秒前」用 */
  at: number;
}

export interface TelemetryError {
  seq: number;
  kind: SpanKind;
  label: string;
  message: string;
  code?: string;
  status?: number;
  hint?: string;
  stack?: string;
  /** 10 秒内重复出现几次；不是错误条数 */
  count: number;
  at: number;
}

export interface SpanAggregate {
  kind: SpanKind;
  label: string;
  count: number;
  errors: number;
  /** 取整后的毫秒 */
  p50: number;
  p95: number;
  max: number;
  /** 0–1，保留三位小数 */
  errorRate: number;
}

export interface TelemetrySnapshot {
  enabled: boolean;
  spans: Span[];
  errors: TelemetryError[];
  aggregates: SpanAggregate[];
  at: number;
}

export type TelemetryListener = (snapshot: TelemetrySnapshot) => void;

export interface TimedOptions<T> {
  /** 返回结果有几行（列表 = length，单对象 = 1，void 不填）。代理层用它区分 read 的行数。 */
  rows?: (result: T) => number | undefined;
}

export interface RecordErrorInput {
  kind?: SpanKind;
  /** 人看的定位：`remote.updateWorkout`、`app/error` 这类，不是文件绝对路径 */
  label: string;
  error?: unknown;
  message?: string;
  code?: string;
  status?: number;
  hint?: string;
}

let enabled = process.env.NEXT_PUBLIC_TELEMETRY !== "off";

let spans: Span[] = [];
let errors: TelemetryError[] = [];
let seq = 0;
let cachedSnapshot: TelemetrySnapshot | null = null;
const listeners = new Set<TelemetryListener>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

interface StoredTelemetry {
  v: 1;
  seq: number;
  spans: Span[];
  errors: TelemetryError[];
}

function sessionStore(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function isSpan(value: unknown): value is Span {
  if (typeof value !== "object" || value === null) return false;
  const span = value as Partial<Span>;
  return (
    typeof span.seq === "number" &&
    typeof span.kind === "string" &&
    typeof span.label === "string" &&
    typeof span.ms === "number" &&
    typeof span.ok === "boolean" &&
    typeof span.at === "number"
  );
}

function isTelemetryError(value: unknown): value is TelemetryError {
  if (typeof value !== "object" || value === null) return false;
  const error = value as Partial<TelemetryError>;
  return (
    typeof error.seq === "number" &&
    typeof error.kind === "string" &&
    typeof error.label === "string" &&
    typeof error.message === "string" &&
    typeof error.count === "number" &&
    typeof error.at === "number"
  );
}

/**
 * 把上一次（同一标签页）的读数接回来。
 *
 * 为什么不是纯内存：诊断页是独立路由，用户点过去时上一页的 JS 上下文已经没了，
 * 纯内存等于「一打开诊断页永远空白」。sessionStorage 只在当前标签页、关掉即没，
 * 不写 localStorage，也不跨标签页串数据。
 */
function hydrateFromSession(): void {
  if (!enabled) return;
  const store = sessionStore();
  if (!store) return;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<StoredTelemetry>;
    if (parsed?.v !== 1) return;
    const storedSpans = Array.isArray(parsed.spans) ? parsed.spans.filter(isSpan) : [];
    const storedErrors = Array.isArray(parsed.errors) ? parsed.errors.filter(isTelemetryError) : [];
    spans = storedSpans.slice(-MAX_SPANS);
    errors = storedErrors.slice(-MAX_ERRORS);
    const lastSeq = Math.max(0, ...spans.map((span) => span.seq), ...errors.map((error) => error.seq));
    seq = typeof parsed.seq === "number" && Number.isFinite(parsed.seq) ? Math.max(parsed.seq, lastSeq) : lastSeq;
  } catch {
    // 坏数据当没存过；诊断不能因为上一页写坏了就白屏
  }
}

/** 立刻把当前读数写进 sessionStorage（pagehide 与测试用；正常走 250ms 节流）。 */
export function flushTelemetryPersistence(): void {
  if (!enabled) return;
  const store = sessionStore();
  if (!store) return;
  try {
    const payload: StoredTelemetry = { v: 1, seq, spans, errors };
    store.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // 配额满/隐私模式禁用存储：遥测不能反过来把页面弄坏
  }
}

function schedulePersist(): void {
  if (!enabled || persistTimer !== null) return;
  if (typeof window === "undefined") return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    flushTelemetryPersistence();
  }, PERSIST_DELAY_MS);
}

function clearPersisted(): void {
  const store = sessionStore();
  if (!store) return;
  try {
    store.removeItem(STORAGE_KEY);
  } catch {
    // 同上
  }
}

function nowMs(): number {
  try {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  } catch {
    return Date.now();
  }
}

function invalidate(): void {
  cachedSnapshot = null;
}

function notify(): void {
  const snapshot = snapshotTelemetry();
  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch {
      // 订阅者自己炸了不关遥测的事
    }
  }
}

export function isTelemetryEnabled(): boolean {
  return enabled;
}

/** 只给测试与「诊断页自己关掉探针」用；正式逻辑走 env。 */
export function setTelemetryEnabled(next: boolean): void {
  enabled = next;
  if (!next) clearPersisted();
  invalidate();
  notify();
}

export function subscribeTelemetry(listener: TelemetryListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil(p * sorted.length) - 1;
  const index = Math.min(sorted.length - 1, Math.max(0, rank));
  return Math.round(sorted[index] ?? 0);
}

export function aggregate(): SpanAggregate[] {
  const groups = new Map<string, Span[]>();
  for (const span of spans) {
    const key = `${span.kind}\u0000${span.label}`;
    const bucket = groups.get(key);
    if (bucket) bucket.push(span);
    else groups.set(key, [span]);
  }

  const result: SpanAggregate[] = [];
  for (const bucket of groups.values()) {
    const durations = bucket.map((span) => span.ms).sort((a, b) => a - b);
    const errorCount = bucket.filter((span) => !span.ok).length;
    const first = bucket[0];
    if (!first) continue;
    result.push({
      kind: first.kind,
      label: first.label,
      count: bucket.length,
      errors: errorCount,
      p50: percentile(durations, 0.5),
      p95: percentile(durations, 0.95),
      max: Math.round(durations[durations.length - 1] ?? 0),
      errorRate: Math.round((errorCount / bucket.length) * 1000) / 1000,
    });
  }

  return result.sort((a, b) => b.p95 - a.p95 || a.label.localeCompare(b.label));
}

export function snapshotTelemetry(): TelemetrySnapshot {
  if (!cachedSnapshot) {
    cachedSnapshot = {
      enabled,
      spans: spans.slice(),
      errors: errors.slice(),
      aggregates: aggregate(),
      at: Date.now(),
    };
  }
  return cachedSnapshot;
}

export function resetTelemetry(): void {
  spans = [];
  errors = [];
  seq = 0;
  clearPersisted();
  invalidate();
  notify();
}

function thresholdFor(kind: SpanKind): number {
  return SLOW_THRESHOLDS_MS[kind] ?? SLOW_THRESHOLDS_MS.ui;
}

function pushSpan(input: Omit<Span, "seq" | "slow" | "at">): void {
  seq += 1;
  const span: Span = {
    ...input,
    seq,
    slow: input.ms >= thresholdFor(input.kind),
    at: Date.now(),
  };
  spans.push(span);
  while (spans.length > MAX_SPANS) spans.shift();
  invalidate();
  schedulePersist();
}

function readField(source: unknown, key: string): unknown {
  if (typeof source !== "object" || source === null) return undefined;
  try {
    return (source as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

function readText(source: unknown, key: string): string | undefined {
  const value = readField(source, key);
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readNumber(source: unknown, key: string): number | undefined {
  const value = readField(source, key);
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function describeThrown(error: unknown): { message: string; code?: string; status?: number; hint?: string; stack?: string } {
  const text =
    typeof error === "string" ? error : readText(error, "message") ?? (error instanceof Error ? error.message : undefined);

  const stack = error instanceof Error ? error.stack : readText(error, "stack");

  return {
    message: text && text.length > 0 ? text : "未知错误",
    code: readText(error, "code"),
    status: readNumber(error, "status"),
    hint: readText(error, "hint"),
    stack: stack ? stack.slice(0, STACK_LIMIT) : undefined,
  };
}

/**
 * 记一条错误。永不抛。
 *
 * 去重键是「label + message + code」：同一段重试逻辑每 2 秒失败一次时，
 * 错误表里应该只有一条 count=15，而不是 30 条把前面真正有用的现场挤掉。
 */
export function recordError(input: RecordErrorInput): void {
  if (!enabled) return;

  try {
    const detail = describeThrown(input.error);
    const message = input.message ?? detail.message;
    const code = input.code ?? detail.code;
    const status = input.status ?? detail.status;
    const hint = input.hint ?? detail.hint;
    const now = Date.now();
    const key = `${input.label}\u0000${message}\u0000${code ?? ""}`;

    for (let i = errors.length - 1; i >= 0; i -= 1) {
      const existing = errors[i];
      if (!existing) continue;
      if (now - existing.at > ERROR_DEDUPE_MS) break;
      const existingKey = `${existing.label}\u0000${existing.message}\u0000${existing.code ?? ""}`;
      if (existingKey === key) {
        existing.count += 1;
        invalidate();
        schedulePersist();
        notify();
        return;
      }
    }

    seq += 1;
    errors.push({
      seq,
      kind: input.kind ?? "ui",
      label: input.label,
      message,
      code,
      status,
      hint,
      stack: detail.stack,
      count: 1,
      at: now,
    });
    while (errors.length > MAX_ERRORS) errors.shift();
    invalidate();
    schedulePersist();
    notify();
  } catch {
    // 铁律：上报自己炸了也不许把调用点带走
  }
}

/** 列表 → 行数，单对象 → 1，void/null → 不记。 */
export function inferRows(result: unknown): number | undefined {
  if (Array.isArray(result)) return result.length;
  if (result === null || result === undefined) return undefined;
  if (typeof result === "object") return 1;
  return undefined;
}

/**
 * 包住一次异步动作：成功/失败都记一条 span，失败原样抛出。
 * 关闭遥测时连 `performance.now()` 都不取。
 */
export async function timed<T>(
  kind: SpanKind,
  label: string,
  fn: () => T | Promise<T>,
  options?: TimedOptions<T>,
): Promise<T> {
  if (!enabled) return fn();

  const started = nowMs();
  try {
    const result = await fn();
    const ms = Math.max(0, Math.round(nowMs() - started));
    let rows: number | undefined;
    try {
      rows = options?.rows ? options.rows(result) : inferRows(result);
    } catch {
      rows = undefined;
    }
    pushSpan({ kind, label, ms, ok: true, rows });
    notify();
    return result;
  } catch (error) {
    const ms = Math.max(0, Math.round(nowMs() - started));
    try {
      pushSpan({ kind, label, ms, ok: false });
    } catch {
      // 忽略
    }
    recordError({ kind, label, error });
    throw error;
  }
}

/** 一种操作的「连续慢」读数：最近 count 次都超过该 kind 的阈值。 */
export interface SlowStreak {
  kind: SpanKind;
  count: number;
  /** 最近一次耗时（ms） */
  ms: number;
  /** 最近一次调用的 label，提示里用来说明慢在哪一步 */
  label: string;
}

/**
 * 找出**每种 kind 末尾连续 slow 的段**（M5-5）。
 *
 * 为什么按 kind 分别看而不是看全局末尾：读和写经常交替出现
 * （读列表 → 写一笔 → 再读），若按全局算，中间夹一次写就把「读一直慢」打断了，
 * 提示永远亮不起来。按 kind 取末尾连续段，更接近用户实际感受。
 *
 * 恢复一次正常（末尾出现非 slow）就返回空——提示不该比问题活得久。
 */
export function slowStreaks(spans: Span[], minStreak = 3): SlowStreak[] {
  if (minStreak < 1) return [];

  const byKind = new Map<SpanKind, Span[]>();
  for (const span of spans) {
    const list = byKind.get(span.kind);
    if (list) list.push(span);
    else byKind.set(span.kind, [span]);
  }

  const streaks: SlowStreak[] = [];
  for (const [kind, list] of byKind) {
    let count = 0;
    let last: Span | null = null;
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (!list[i].slow) break;
      count += 1;
      if (!last) last = list[i];
    }
    if (count >= minStreak && last) {
      streaks.push({ kind, count, ms: last.ms, label: last.label });
    }
  }

  return streaks.sort((a, b) => b.count - a.count || b.ms - a.ms);
}

// 跨页读数：先把上一页的接回来，再挂一个「页面要走时立刻落盘」。
// 放在模块尾部执行：只跑一次，且不依赖任何 React 生命周期。
hydrateFromSession();
try {
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", flushTelemetryPersistence);
  }
} catch {
  // 浏览器不让挂就算了，250ms 节流那条路还在
}

