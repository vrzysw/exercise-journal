import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 只数「往返次数」的假 client（M6-0）。
 *
 * 和 `remote-adapter.test.ts` 里的假 client 一样不联网，区别是这里**关心调用次数**：
 * 每发生一次 `.from(table)` 的终结（await / then）就记一条，用来把「现在到底几次请求」
 * 变成可断言的数字。M6-4 换成 RPC 之后，同一组用例的数字应当下降。
 *
 * 刻意不模拟延迟：这里量的是**次数**，不是耗时；耗时看 docs/30 的压测。
 */

export type CountedOp = "select" | "insert" | "update" | "upsert" | "delete";

export interface CountedCall {
  table: string;
  op: CountedOp;
  payload: unknown;
  /** M6-2 起也记下分页/过滤参数，用来断言 `.range()` 与 `.gte()` 真的发出去了 */
  filters?: {
    gte?: [string, unknown];
    range?: [number, number];
    order?: [string, boolean][];
  };
}

export interface CountedResult {
  data?: unknown;
  error?: { message: string; code?: string; status?: number } | null;
}

export type CountedHandler = (call: CountedCall) => CountedResult | undefined;

export interface CountingClient {
  client: SupabaseClient;
  calls: CountedCall[];
  /** 只看某张表的往返次数；不传表名 = 全部。 */
  count(table?: string): number;
  /** 用例之间复用同一个 client 时清账。 */
  reset(): void;
  /** 按顺序打印「表:动作」，断言顺序时比整对象好读。 */
  sequence(): string[];
}

export function countingClient(
  handler: CountedHandler = () => undefined,
  options: { userId?: string | null } = {},
): CountingClient {
  const calls: CountedCall[] = [];
  const userId = options.userId === undefined ? "user-a" : options.userId;

  const from = (table: string) => {
    const call: CountedCall = { table, op: "select", payload: null };
    let single = false;

    const finish = (): CountedResult => {
      calls.push(call);
      const result = handler(call) ?? {};
      if (result.error !== undefined) return { data: result.data ?? null, error: result.error };
      if (result.data !== undefined) return { data: result.data, error: null };
      if (single) return { data: null, error: null };
      return { data: call.op === "select" ? [] : null, error: null };
    };

    const builder = {
      select(columns?: string) {
        if (call.op === "select") call.payload = columns ?? null;
        return builder;
      },
      insert(payload: unknown) {
        call.op = "insert";
        call.payload = payload;
        return builder;
      },
      update(payload: unknown) {
        call.op = "update";
        call.payload = payload;
        return builder;
      },
      upsert(payload: unknown) {
        call.op = "upsert";
        call.payload = payload;
        return builder;
      },
      delete() {
        call.op = "delete";
        return builder;
      },
      eq() {
        return builder;
      },
      gte(column: string, value: unknown) {
        call.filters = { ...call.filters, gte: [column, value] };
        return builder;
      },
      lte() {
        return builder;
      },
      in() {
        return builder;
      },
      range(from: number, to: number) {
        call.filters = { ...call.filters, range: [from, to] };
        return builder;
      },
      limit() {
        return builder;
      },
      order(column: string, opts?: { ascending?: boolean }) {
        const orders = call.filters?.order ?? [];
        call.filters = { ...call.filters, order: [...orders, [column, opts?.ascending ?? true]] };
        return builder;
      },
      maybeSingle() {
        single = true;
        return builder;
      },
      then(resolve: (value: CountedResult) => unknown, reject: (reason: unknown) => unknown) {
        return Promise.resolve(finish()).then(resolve, reject);
      },
    };
    return builder;
  };

  /**
   * M6-6：聚合读走 `client.rpc()`。
   * 也数一次往返、也交给同一个 handler —— 表名记成 `rpc:<函数名>`，
   * 断言顺序时能直接看出「哪一步换了 RPC」。
   */
  const rpc = (fn: string, args?: unknown) => {
    const call: CountedCall = { table: `rpc:${fn}`, op: "select", payload: args ?? null };
    const finish = (): CountedResult => {
      calls.push(call);
      const result = handler(call) ?? {};
      if (result.error !== undefined) return { data: result.data ?? null, error: result.error };
      if (result.data !== undefined) return { data: result.data, error: null };
      return { data: [], error: null };
    };
    return {
      then(resolve: (value: CountedResult) => unknown, reject: (reason: unknown) => unknown) {
        return Promise.resolve(finish()).then(resolve, reject);
      },
    };
  };

  const client = {
    from,
    rpc,
    auth: {
      // 与 remote-adapter.test.ts 相同：先读本地会话（离线可读），读不到才回退 getUser()。
      async getSession() {
        return { data: { session: userId === null ? null : { user: { id: userId } } }, error: null };
      },
      async getUser() {
        return userId === null
          ? { data: { user: null }, error: null }
          : { data: { user: { id: userId } }, error: null };
      },
    },
  } as unknown as SupabaseClient;

  return {
    client,
    calls,
    count(table?: string) {
      return table ? calls.filter((call) => call.table === table).length : calls.length;
    },
    reset() {
      calls.length = 0;
    },
    sequence() {
      return calls.map((call) => `${call.table}:${call.op}`);
    },
  };
}
