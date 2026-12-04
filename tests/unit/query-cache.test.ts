import { beforeEach, describe, expect, it } from "vitest";

import {
  QUERY_CACHE_TTL_MS,
  cachedQuery,
  invalidateQueryCache,
  queryCacheStats,
  queryKey,
} from "@/data/cache/query-cache";

/**
 * M6-3 的验收点：**重复读只发一次，写后立刻失效**。
 *
 * 这里不碰 React、不碰 localStorage——缓存是纯函数 + 模块级 Map，
 * 所以可以直接注入 `now` 来测 TTL 边界，不用等真时间。
 */

beforeEach(() => {
  invalidateQueryCache();
});

describe("查询缓存：TTL 与单飞", () => {
  it("15 秒内命中缓存，不再调 fn", async () => {
    let calls = 0;
    const fn = async () => {
      calls += 1;
      return ["a"];
    };
    const key = queryKey("journal.workouts");

    await cachedQuery(key, fn, 1_000);
    await cachedQuery(key, fn, 1_000 + QUERY_CACHE_TTL_MS - 1);

    expect(calls).toBe(1);
  });

  it("过期后重新取", async () => {
    let calls = 0;
    const fn = async () => {
      calls += 1;
      return [calls];
    };
    const key = queryKey("journal.workouts");

    await cachedQuery(key, fn, 1_000);
    const second = await cachedQuery(key, fn, 1_000 + QUERY_CACHE_TTL_MS);

    expect(calls).toBe(2);
    expect(second).toEqual([2]);
  });

  it("同一个 key 并发只发一次请求（单飞）", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const fn = async () => {
      calls += 1;
      await gate;
      return ["x"];
    };
    const key = queryKey("journal.routines");

    const first = cachedQuery(key, fn, 1_000);
    const second = cachedQuery(key, fn, 1_000);
    release();

    await expect(Promise.all([first, second])).resolves.toEqual([["x"], ["x"]]);
    expect(calls).toBe(1);
  });

  it("参数键顺序不同也命中同一条", async () => {
    let calls = 0;
    const fn = async () => {
      calls += 1;
      return [];
    };

    await cachedQuery(queryKey("page", { limit: 50, offset: 0 }), fn, 1_000);
    await cachedQuery(queryKey("page", { offset: 0, limit: 50 }), fn, 1_000);

    expect(calls).toBe(1);
  });

  it("失败不缓存：下一次真的再发", async () => {
    let calls = 0;
    const fn = async () => {
      calls += 1;
      throw new Error("断网");
    };
    const key = queryKey("journal.bodyMetrics");

    await expect(cachedQuery(key, fn, 1_000)).rejects.toThrow("断网");
    await expect(cachedQuery(key, fn, 1_000)).rejects.toThrow("断网");

    expect(calls).toBe(2);
    expect(queryCacheStats().size).toBe(0);
  });
});

describe("查询缓存：失效", () => {
  it("invalidate 之后重新取", async () => {
    let calls = 0;
    const fn = async () => {
      calls += 1;
      return [calls];
    };
    const key = queryKey("journal.dietEntries");

    await cachedQuery(key, fn, 1_000);
    invalidateQueryCache();
    const again = await cachedQuery(key, fn, 1_000);

    expect(calls).toBe(2);
    expect(again).toEqual([2]);
  });

  it("清缓存时还在路上的请求不会把旧值填回去", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fn = async () => {
      await gate;
      return ["旧"];
    };
    const key = queryKey("journal.workouts");

    const pending = cachedQuery(key, fn, 1_000);
    invalidateQueryCache();
    release();
    await expect(pending).resolves.toEqual(["旧"]);

    expect(queryCacheStats().size).toBe(0);
    // 下一次调用必须重新请求，而不是拿到那条已失效的在途结果
    const next = await cachedQuery(key, async () => ["新"], 1_000);
    expect(next).toEqual(["新"]);
  });
});
