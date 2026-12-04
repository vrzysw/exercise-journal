/**
 * 错误的「形状」判断与描述——`queued-adapter` 与 `remote-journal-adapter` 共用。
 *
 * 为什么单独一个文件：
 *  1. 断网时 supabase-js 交回来的不是 `Error`，而是 `{ message, details, hint, code }` 这样的普通对象，
 *     甚至三个字符串全空。M4 的第一次真实断网演练就撞到了：界面弹出
 *     「保存训练记录失败（[object Object]）」——因为 `String(那个对象)` 就是 "[object Object]"。
 *  2. 更严重的是：这层包装把「网络断了」这件事的原始形状丢掉了，离线队列因此认不出它，
 *     于是一条记录既没进队列、也没落本机，只给用户看一句看不懂的话。
 *
 * 所以这里只做两件事：**把原因描述成人话**，以及**判断它是不是"够不着服务器"**。
 * 不判断「业务错误」（4xx/5xx 有明确 code）——那种重放一百次也一样，不该进队列。
 */

export const TRANSPORT_MESSAGE_PATTERN =
  /failed to fetch|network ?error|fetch failed|load failed|aborted|offline|internet disconnected|err_internet/i;

/** 断网类错误：抛它，离线队列才认得出「这是网络问题，不是记录有问题」。 */
export class TransportFailure extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "TransportFailure";
    if (options && "cause" in options) this.cause = options.cause;
  }
}

/** PostgREST 错误对象上我们真正需要的三个字段（阶段三 M5-3）。 */
export interface ErrorFields {
  code?: string;
  status?: number;
  hint?: string;
}

/**
 * 从 PostgREST 的错误对象里挑出 code / status / hint。
 *
 * 阶段二 `fail()` 只留了一句人话，`429` 和 `42501 (RLS 拒绝)` 在界面上长得一模一样；
 * 诊断页要能一眼分开，就得把这三个字段带出来。
 */
export function pickErrorFields(cause: unknown): ErrorFields {
  if (!isRecord(cause)) return {};
  const code = text(cause.code);
  const hint = text(cause.hint);
  const status = typeof cause.status === "number" && Number.isFinite(cause.status) ? cause.status : undefined;
  return {
    code: code || undefined,
    status,
    hint: hint || undefined,
  };
}

/**
 * 云端明确拒绝（不是断网）时抛的错误。带 code / status / hint / table，
 * 界面照旧显示同一条人话；诊断页与失败箱能据此分清「429 等会儿再来」还是「RLS 拒绝别试了」。
 *
 * 注意：`isTerminalFailure` 走的是 `cause` 链，所以必须把原始错误挂在 `cause` 上。
 */
export class JournalDataError extends Error {
  code?: string;
  status?: number;
  hint?: string;
  table?: string;

  constructor(
    message: string,
    options?: { cause?: unknown; code?: string; status?: number; hint?: string; table?: string },
  ) {
    super(message);
    this.name = "JournalDataError";
    if (options) {
      if ("cause" in options) this.cause = options.cause;
      this.code = options.code;
      this.status = options.status;
      this.hint = options.hint;
      this.table = options.table;
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * 把任意异常描述成一句能读的话。**永远不返回 "[object Object]"**。
 *
 * 优先级：message → name → code → JSON（截断）→ 兜底文案。
 * PostgREST 的错误常常只有 `code`（如 "42501"），这时候把 code 带出来比"未知错误"有用。
 */
export function describeError(cause: unknown): string {
  if (cause == null) return "未知错误";
  if (typeof cause === "string") return cause.trim() || "未知错误";

  if (cause instanceof Error) {
    const message = text(cause.message);
    if (message) return message;
    const name = text(cause.name);
    return name && name !== "Error" ? name : "未知错误";
  }

  if (isRecord(cause)) {
    const message = text(cause.message);
    if (message) return message;
    const details = text(cause.details);
    if (details) return details;
    const name = text(cause.name);
    if (name) return name;
    const code = text(cause.code);
    if (code) return `错误码 ${code}`;
    const status = typeof cause.status === "number" ? cause.status : null;
    if (status !== null) return `HTTP ${status}`;
    try {
      const json = JSON.stringify(cause);
      if (json && json !== "{}") return json.length > 160 ? `${json.slice(0, 157)}…` : json;
    } catch {
      // 循环引用之类：走兜底
    }
  }

  return "未知错误";
}

/**
 * 这个错误是不是「够不着服务器」。
 *
 * 认这几类：
 *  - `TransportFailure`（我们自己抛的）
 *  - 字符串 / `Error` / 普通对象里的 `message` 命中网络关键词
 *  - `name === "AbortError"`（请求被浏览器取消）
 *  - `status === 0`（XHR 风格的成功/失败哨兵）
 *  - **PostgREST 把传输失败包装成 `{ code: "", message: "" }`**：有 `code` 字段但为空、且没有 HTTP 状态
 *    —— 真实业务错误一定带 code（如 "42501" permission denied），空 code 意味着请求根本没到 PostgREST
 *  - `cause` 链上的任意一层满足上述条件
 */
export function isTransportFailure(cause: unknown): boolean {
  return checkTransportFailure(cause, 0);
}

function checkTransportFailure(cause: unknown, depth: number): boolean {
  if (depth > 4) return false;

  if (cause instanceof TransportFailure) return true;

  if (typeof cause === "string") return TRANSPORT_MESSAGE_PATTERN.test(cause);

  if (cause instanceof Error) {
    if (cause.name === "AbortError") return true;
    if (TRANSPORT_MESSAGE_PATTERN.test(cause.message)) return true;
    const nested = (cause as { cause?: unknown }).cause;
    return nested !== undefined && checkTransportFailure(nested, depth + 1);
  }

  if (!isRecord(cause)) return false;

  const name = text(cause.name);
  if (name === "AbortError") return true;

  if (typeof cause.status === "number" && cause.status === 0) return true;

  const message = text(cause.message);
  if (message && TRANSPORT_MESSAGE_PATTERN.test(message)) return true;

  // PostgREST 传输失败：有 code 字段但为空，且没有 HTTP 状态
  const hasCodeField = "code" in cause;
  const code = text(cause.code);
  const hasStatus = typeof cause.status === "number";
  if (hasCodeField && code === "" && !hasStatus) return true;

  const nested = cause.cause;
  return nested !== undefined && checkTransportFailure(nested, depth + 1);
}

/**
 * 这个错误是不是「再试也不会好」（M4-7 失败箱）。
 *
 * 一条操作重放失败分两类，界面上的差别很大：
 *  - **够不着服务器**（`isTransportFailure`）→ 排队等着就好，人不用管；
 *  - **云端明确拒收**（约束不满足、权限不够、参数类型错）→ 重放一百次也一样，
 *    继续显示「待同步」只是在骗人说「马上就好」。
 *
 * 判据（任一命中即「不会好」）：
 *  - `status` 是 4xx 且不是 408/429（超时与限流属于「等会儿再来」）；
 *  - 有 PostgREST 的 `code` 且非空（如 `23514` 约束、`42501` 权限、`22P02` 类型）。
 *
 * 刻意不认 5xx：服务端 500 常常是暂时的，归到「会自己好」更安全。
 */
export function isTerminalFailure(cause: unknown): boolean {
  if (isTransportFailure(cause)) return false;
  return checkTerminal(cause, 0);
}

function checkTerminal(cause: unknown, depth: number): boolean {
  if (depth > 4 || cause == null) return false;

  if (cause instanceof Error) {
    const nested = (cause as { cause?: unknown }).cause;
    return nested !== undefined && checkTerminal(nested, depth + 1);
  }

  if (!isRecord(cause)) return false;

  const status = typeof cause.status === "number" ? cause.status : null;
  if (status !== null) {
    const retryable = status === 408 || status === 429;
    if (status >= 400 && status < 500 && !retryable) return true;
  }

  const code = text(cause.code);
  if (code !== "") return true;

  const nested = cause.cause;
  return nested !== undefined && checkTerminal(nested, depth + 1);
}
