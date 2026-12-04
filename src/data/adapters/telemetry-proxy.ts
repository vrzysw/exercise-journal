/**
 * 适配器遥测代理（阶段三 M5-2）。
 *
 * 目的：31 个方法、两个实现（local / remote），一次接上计时，**不改适配器内部一行**。
 * 这样「哪次读写慢」是观测出来的，而不是靠猜；将来新增第 32 个方法也自动被覆盖。
 *
 * 三条约束（都来自阶段二踩过的坑）：
 *   1. 错误必须**保型**。`TransportFailure` 被换成普通 Error，离线队列就认不出断网了；
 *   2. 不改变调用顺序、不改变 `this`（`fn.apply(target, args)`）；
 *   3. 只包函数属性，别的字段原样透传（适配器上将来可能有常量）。
 */

import { timed, type SpanKind } from "@/lib/telemetry";

import type { JournalAdapter } from "./journal-adapter";

export type TelemetryImpl = "local" | "remote";

const READ_METHODS = /^(list|get|exportJournal|previewJournal)/;
const WRITE_METHODS = /^(create|update|delete|restore|clear|import|merge)/;

/**
 * 方法名 → span 类型。
 *   · `list*` / `get*` / `exportJournal*` / `previewJournalImport` → read
 *   · 增删改、清空、导入、合并 → write
 *   · `ensureSeeded` 是本地播种，不算网络 → ui
 */
export function spanKindForMethod(method: string): SpanKind {
  if (method === "ensureSeeded") return "ui";
  if (READ_METHODS.test(method)) return "read";
  if (WRITE_METHODS.test(method)) return "write";
  return "ui";
}

export function withTelemetry<T extends JournalAdapter>(adapter: T, impl: TelemetryImpl): T {
  return new Proxy(adapter, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (typeof prop !== "string" || typeof value !== "function") return value;

      const fn = value as (...args: unknown[]) => Promise<unknown>;
      const kind = spanKindForMethod(prop);
      const label = `${impl}.${prop}`;

      return (...args: unknown[]) => timed(kind, label, () => fn.apply(target, args));
    },
  }) as T;
}
