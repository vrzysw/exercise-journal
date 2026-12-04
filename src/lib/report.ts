/**
 * 错误上报的唯一出口（阶段二 M0-3）。
 *
 * 为什么现在只 warn、不接 Sentry：
 *   接一个平台要先装 SDK、配 DSN、处理 sourcemap 上传——那是"有人看报表"之后的事。
 *   现在这个原型的错误页面第一步只需要**不白屏、能重试、留一条可回溯的日志**。
 *   所以这里做成一个"有上报器就用上报器，没有就 console.warn"的钩子：
 *   将来接 Sentry / 自建接口，只改 getErrorSink 的挂载方式，业务代码一个字不动。
 *
 * 铁律：这个文件里的任何路径都不许抛错。
 *   错误上报把自己炸了，比不报还糟——调用点都在 catch / useEffect 里，没有人再接住它。
 */

import { recordError } from "@/lib/telemetry";

export interface ErrorPayload {
  name: string;
  message: string;
  stack?: string;
  /** Next 的服务端错误会带 digest（两次构建同一次错误可对号），客户端错误没有 */
  digest?: string;
  /** 出错位置，人看的：'app/error'、'journal/new' 这类，不是文件绝对路径 */
  where: string;
  at: string;
}

export type ErrorSink = (payload: ErrorPayload) => void;

/**
 * 全局挂载点。外部只需 `window.__EXERCISE_ERROR_SINK__ = fn` 就能接管上报，
 * 不需要 import 本模块——避免上报器反向依赖业务代码。
 */
const SINK_KEY = "__EXERCISE_ERROR_SINK__";

type SinkHolder = { [SINK_KEY]?: ErrorSink };

function getErrorSink(): ErrorSink | null {
  try {
    const holder = globalThis as unknown as SinkHolder;
    const candidate = holder[SINK_KEY];
    return typeof candidate === "function" ? candidate : null;
  } catch {
    return null;
  }
}

export function hasErrorSink(): boolean {
  return getErrorSink() !== null;
}

function describe(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) {
    return { name: error.name || "Error", message: error.message, stack: error.stack };
  }
  if (typeof error === "string") {
    return { name: "StringError", message: error };
  }
  let message: string;
  try {
    message = JSON.stringify(error) ?? String(error);
  } catch {
    // 循环引用、BigInt、抛的是函数……总之 JSON 序列化不了
    message = String(error);
  }
  return { name: error === null ? "NullThrown" : typeof error, message };
}

/**
 * 记录一次错误。永远返回 payload（方便测试与"顺手塞进 UI"），永远不抛。
 */
export function reportError(error: unknown, context: { where: string; digest?: string }): ErrorPayload {
  const base = describe(error);
  const payload: ErrorPayload = {
    ...base,
    digest: context.digest,
    where: context.where,
    at: new Date().toISOString(),
  };

  // 阶段三 M5-3：同一份现场也进遥测（诊断页能看、能导出）。
  // recordError 自己永不抛，所以放在上报器之前——上报器挂了也留得下一条。
  recordError({ kind: "ui", label: context.where, message: payload.message, error });

  const sink = getErrorSink();
  if (sink) {
    try {
      sink(payload);
      return payload;
    } catch {
      // 上报器自己炸了：继续往下走，至少留一条 console
    }
  }

  try {
    // 生产环境也保留这一条：没有 DSN 的时候，浏览器控制台是唯一的现场
    console.warn(
      `[report] ${payload.where} · ${payload.name}: ${payload.message}`,
      payload.digest ? `digest=${payload.digest}` : "",
    );
  } catch {
    // 连 console 都没有（极端的受限环境）
  }

  return payload;
}
