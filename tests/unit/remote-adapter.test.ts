import { describe, expect, it } from "vitest";

import type { SupabaseClient } from "@supabase/supabase-js";

import { EMPTY_JOURNAL_STORE, JOURNAL_STORE_VERSION, type JournalStore, type WorkoutLog } from "@/domain";
import { serializeJournal } from "@/data/storage/journal-transfer";
import { localJournalAdapter } from "@/data/adapters";
import { isRemoteJournal, useLocalJournal, useRemoteJournal } from "@/data/adapters";
import { listWorkouts } from "@/data/repositories";
import {
  NOT_SIGNED_IN_MESSAGE,
  createRemoteJournalAdapter,
} from "@/data/adapters/remote-journal-adapter";
import { isNetworkError } from "@/data/sync/queued-adapter";
import { JournalDataError } from "@/data/sync/transport-error";

/**
 * 远程适配器的单测：**不联网**，注入一个假的 Supabase client。
 * 假 client 只模拟本适配器用到的形状：`from(table)` 链式 + `auth.getUser()`。
 * 每个用例用 handler 决定这次调用返回什么，并记录调用顺序（用来断言"先清后写"）。
 */

type Filter = [string, unknown];

interface Call {
  table: string;
  op: "select" | "insert" | "update" | "upsert" | "delete";
  payload: unknown;
  filters: Filter[];
  order: { column: string; ascending: boolean } | null;
  single: "maybe" | null;
}

type Result = { data?: unknown; error?: { message: string } | null };

function makeClient(
  handler: (call: Call) => Result | undefined,
  options: { userId?: string | null } = {},
): { client: SupabaseClient; calls: Call[] } {
  const calls: Call[] = [];
  const userId = options.userId === undefined ? "user-a" : options.userId;

  const from = (table: string) => {
    const call: Call = { table, op: "select", payload: null, filters: [], order: null, single: null };
    const builder = {
      select(columns?: string) {
        if (call.op === "select") call.payload = columns;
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
      eq(column: string, value: unknown) {
        call.filters.push([column, value]);
        return builder;
      },
      order(column: string, opts?: { ascending?: boolean }) {
        call.order = { column, ascending: opts?.ascending ?? true };
        return builder;
      },
      maybeSingle() {
        call.single = "maybe";
        return builder;
      },
      then(resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) {
        calls.push(call);
        const result = handler(call) ?? { data: null, error: null };
        return Promise.resolve({ error: null, ...result }).then(resolve, reject);
      },
    };
    return builder;
  };

  const client = {
    from,
    auth: {
      // 默认「有本地会话」：适配器先读 getSession()（离线也能读），读不到才回退 getUser()。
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

  return { client, calls };
}

const workoutRow = {
  id: "w-1",
  date: "2026-11-24",
  session_name: "周一 · 上肢推",
  duration_min: 60,
  note: null,
  created_at: "2026-11-24T07:00:00.000Z",
  updated_at: "2026-11-24T07:00:00.000Z",
  revision: 3,
  sets: [
    { exercise_id: "x-barbell-row", reps: 10, weight_kg: "60.00", rpe: null, position: 1 },
    { exercise_id: "x-bench-press", reps: 8, weight_kg: "80.00", rpe: 8, position: 0 },
  ],
};

describe("远程适配器：与本地契约一致", () => {
  it("29 个方法与本地实现一一对应", () => {
    const { client } = makeClient(() => undefined);
    const adapter = createRemoteJournalAdapter(client);
    expect(Object.keys(adapter).sort()).toEqual(Object.keys(localJournalAdapter).sort());
  });

  it("登录后切到云端、退出后切回本机，仓储出口跟着换", async () => {
    const { client } = makeClient(() => ({ data: [workoutRow] }));
    try {
      useRemoteJournal(client);
      expect(isRemoteJournal()).toBe(true);
      const logs = await listWorkouts();
      expect(logs[0].sessionName).toBe("周一 · 上肢推");
    } finally {
      useLocalJournal();
    }
    expect(isRemoteJournal()).toBe(false);
  });
});

describe("远程适配器：读与映射", () => {
  it("snake_case 在上车时就翻掉，sets 按 position 排好序", async () => {
    const { client } = makeClient(() => ({ data: [workoutRow] }));
    const adapter = createRemoteJournalAdapter(client);

    const logs = await adapter.listWorkouts();
    expect(logs).toHaveLength(1);
    expect(logs[0].sessionName).toBe("周一 · 上肢推");
    expect(logs[0].durationMin).toBe(60);
    expect(logs[0].revision).toBe(3);
    expect(logs[0].sets.map((set) => set.exerciseId)).toEqual(["x-bench-press", "x-barbell-row"]);
    expect(logs[0].sets[1].weightKg).toBe(60);
    expect(logs[0].sets[0].rpe).toBe(8);
    expect(logs[0].sets[1].rpe).toBeNull();
  });

  it("没登录就抛人话，不返回空数组", async () => {
    const { client } = makeClient(() => ({ data: [] }), { userId: null });
    const adapter = createRemoteJournalAdapter(client);
    await expect(adapter.listWorkouts()).rejects.toThrow(NOT_SIGNED_IN_MESSAGE);
  });

  it("断网时也认得出「已登录」：只读本地会话，完全不去碰 getUser()", async () => {
    // 真机踩过：断网后 getUser() 必然失败，若据此抛「还没登录」，
    // 离线新增就永远进不了队列（M3-4 的写穿等于白做）。
    let getUserCalls = 0;
    const { client } = makeClient(() => ({ data: [] }));
    (client as unknown as { auth: Record<string, unknown> }).auth = {
      async getSession() {
        return { data: { session: { user: { id: "user-1" } } }, error: null };
      },
      async getUser() {
        getUserCalls += 1;
        throw new TypeError("Failed to fetch");
      },
    };
    const adapter = createRemoteJournalAdapter(client);

    await expect(adapter.listWorkouts()).resolves.toEqual([]);
    expect(getUserCalls).toBe(0);
  });
});

describe("远程适配器：写入与乐观锁", () => {
  it("新建训练时组次带 position，且 owner_id 落在每一行", async () => {
    const { client, calls } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "insert") return { data: null };
      if (call.table === "workout_sets" && call.op === "delete") return { data: null };
      if (call.table === "workout_sets" && call.op === "insert") return { data: null };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const log = await adapter.createWorkout({
      date: "2026-11-27",
      sessionName: "临时测试",
      durationMin: 45,
      note: "  ",
      sets: [
        { exerciseId: "x-bench-press", reps: 8, weightKg: 60 },
        { exerciseId: "x-barbell-row", reps: 10, weightKg: 50, rpe: 7 },
      ],
    });

    expect(log.id.startsWith("w-")).toBe(true);
    expect(log.note).toBeNull();

    const setInsert = calls.find((call) => call.table === "workout_sets" && call.op === "insert");
    expect(setInsert).toBeDefined();
    const rows = setInsert?.payload as Array<Record<string, unknown>>;
    expect(rows.map((row) => row.position)).toEqual([0, 1]);
    expect(rows.every((row) => row.owner_id === "user-a")).toBe(true);
    expect(rows[1].rpe).toBe(7);
  });

  it("更新时带 revision 条件；影响 0 行说明被别人改过 → 返回 null", async () => {
    let updateFilters: Filter[] = [];
    const { client } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "select") return { data: workoutRow };
      if (call.table === "workouts" && call.op === "update") {
        updateFilters = call.filters;
        return { data: [] };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const result = await adapter.updateWorkout("w-1", {
      date: "2026-11-25",
      sessionName: "改过的名字",
      durationMin: 50,
      note: null,
      sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 82.5, rpe: 9 }],
    });

    expect(result).toBeNull();
    expect(updateFilters).toContainEqual(["revision", 3]);
    expect(updateFilters).toContainEqual(["id", "w-1"]);
  });
});

describe("远程适配器：撤销的三态", () => {
  const snapshot: WorkoutLog = {
    id: "w-2",
    date: "2026-11-26",
    sessionName: "快照",
    durationMin: null,
    note: null,
    sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60, rpe: null }],
    createdAt: "2026-11-26T07:00:00.000Z",
    updatedAt: "2026-11-26T07:00:00.000Z",
    revision: 1,
  };

  it("同 id 已被改成别的内容 → conflict，且不覆盖对方", async () => {
    const { client, calls } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "select") {
        return { data: { ...workoutRow, id: "w-2", session_name: "别人改的", sets: [] } };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    await expect(adapter.restoreWorkout(snapshot)).resolves.toBe("conflict");
    expect(calls.some((call) => call.op === "upsert")).toBe(false);
  });

  it("记录已不在 → upsert 写回去（restored）", async () => {
    const { client, calls } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "select") return { data: null };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    await expect(adapter.restoreWorkout(snapshot)).resolves.toBe("restored");
    const upsert = calls.find((call) => call.table === "workouts" && call.op === "upsert");
    expect(upsert).toBeDefined();
    expect((upsert?.payload as Record<string, unknown>).session_name).toBe("快照");
  });

  // 2026-11-30 线上事故：时长填 0 的那条被云端约束拒掉，队列永久卡在「待同步 1 条」。
  // 两个修复各钉一条：①写出去之前把 0 归一成 null ②失败必须带上原文，不能只回一个 "failed"。
  it("时长 0 写出去要变成 null（云端约束是 1–600）", async () => {
    const { client, calls } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "select") return { data: null };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    await adapter.restoreWorkout({ ...snapshot, durationMin: 0 });
    const upsert = calls.find((call) => call.table === "workouts" && call.op === "upsert");
    expect((upsert?.payload as Record<string, unknown>).duration_min).toBeNull();
  });

  it("upsert 被云端拒掉时抛出原文，而不是吞成 \"failed\"", async () => {
    const { client } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "select") return { data: null };
      if (call.table === "workouts" && call.op === "upsert") {
        return { error: { message: 'new row violates check constraint "workouts_duration_range"' } };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    await expect(adapter.restoreWorkout({ ...snapshot, durationMin: 0 })).rejects.toThrow(
      /workouts_duration_range/,
    );
  });
});

describe("远程适配器：导入是先清后写", () => {
  it("先删四张表，再按文件内容写回", async () => {
    const store: JournalStore = {
      ...EMPTY_JOURNAL_STORE,
      version: JOURNAL_STORE_VERSION,
      workouts: {
        "w-9": {
          id: "w-9",
          date: "2026-11-20",
          sessionName: "导入进来的",
          durationMin: 30,
          note: null,
          sets: [{ exerciseId: "x-bench-press", reps: 5, weightKg: 100, rpe: null }],
          createdAt: "2026-11-20T07:00:00.000Z",
          updatedAt: "2026-11-20T07:00:00.000Z",
          revision: 2,
        },
      },
    };

    const { client, calls } = makeClient(() => undefined);
    const adapter = createRemoteJournalAdapter(client);

    const summary = await adapter.importJournalText(serializeJournal(store));
    expect(summary.ok).toBe(true);

    const tables = calls.filter((call) => call.op === "delete").map((call) => call.table);
    expect(tables).toEqual(expect.arrayContaining(["workouts", "body_metrics", "diet_entries", "routines"]));

    // M6-5 起导入按表分批 insert（不再是逐条 upsert），payload 是一整批
    const insert = calls.find((call) => call.table === "workouts" && call.op === "insert");
    const rows = insert?.payload as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(rows[0].session_name).toBe("导入进来的");
    expect(rows[0].revision).toBe(2);
  });

  it("坏文件一字节不写", async () => {
    const { client, calls } = makeClient(() => undefined);
    const adapter = createRemoteJournalAdapter(client);

    const summary = await adapter.importJournalText("{ 这不是 JSON");
    expect(summary.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });
});

/**
 * 2026-11-29 真实断网演练抓到的两个缺陷（M4-4b）：
 *  ① 断网时 supabase 交回的是 `{ message: "", details: "", hint: "", code: "" }`，
 *     旧实现 `String(cause)` 把它变成「[object Object]」，用户看不懂；
 *  ② 更严重：包装成普通 Error 后，离线队列的 isNetworkError 认不出这是网络问题，
 *     于是那条记录既没进队列、也没落本机 —— 等于「断网记一笔，数据消失」。
 */
describe("远程适配器：断网错误的形状（M4-4b）", () => {
  const emptyPostgrestError = { message: "", details: "", hint: "", code: "" };
  const input = {
    date: "2026-11-29",
    sessionName: "断网演练",
    durationMin: 30,
    note: null,
    sets: [{ exerciseId: "x-bench-press", reps: 8, weightKg: 60 }],
  };

  it("保存失败时不再出现 [object Object]", async () => {
    const { client } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "insert") return { error: emptyPostgrestError };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const error = await adapter.createWorkout(input).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toContain("保存训练记录失败");
    expect(message).not.toContain("[object Object]");
  });

  it("抛出的错要能被离线队列认成「网络断了」", () => {
    // 这一条是上面那个 bug 的守门：队列靠 isNetworkError 决定入不入队。
    const { client } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "insert") return { error: emptyPostgrestError };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    return adapter
      .createWorkout(input)
      .then(() => {
        throw new Error("应该抛错");
      })
      .catch((err: unknown) => {
        expect(isNetworkError(err)).toBe(true);
      });
  });

  it("服务端明确拒绝（有 code）不冒充网络错误", async () => {
    const { client } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "insert") {
        return { error: { message: "permission denied for table workouts", code: "42501" } };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const error = await adapter.createWorkout(input).catch((err: unknown) => err);
    expect(isNetworkError(error)).toBe(false);
    expect((error as Error).message).toContain("permission denied");
    // M5-3：RLS 拒绝要留下 PostgREST 的 code，诊断页才能分清「权限」与「限流」
    expect(error).toBeInstanceOf(JournalDataError);
    expect((error as JournalDataError).code).toBe("42501");
  });

  it("429 限流：保留 status，界面仍是同一句人话", async () => {
    const { client } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "insert") {
        return { error: { message: "Too many requests", status: 429 } };
      }
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const error = await adapter.createWorkout(input).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(JournalDataError);
    expect((error as JournalDataError).status).toBe(429);
    expect(isNetworkError(error)).toBe(false);
  });

  it("删除失败也抛（不能返回 false，否则队列分不清）", async () => {
    const { client } = makeClient((call) => {
      if (call.table === "workouts" && call.op === "delete") return { error: emptyPostgrestError };
      return undefined;
    });
    const adapter = createRemoteJournalAdapter(client);

    const error = await adapter.deleteWorkout("w-1").catch((err: unknown) => err);
    expect(error).toBeInstanceOf(Error);
    expect(isNetworkError(error)).toBe(true);
  });
});
