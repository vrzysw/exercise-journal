/**
 * 查询缓存（M6-3）：给「同一份数据在几个页面来回看」省掉重复请求。
 *
 * 为什么需要它：底部导航在 /journal 几个子页之间切换时，每个页面挂载都会
 * 重新 `list*` 一次；同一次会话里 30 秒内翻来覆去看的还是那几条记录，
 * 请求数却按「页面次数」线性涨。缓存把这段时间的重复请求压成 1 次。
 *
 * 三条边界（写死在这里，不要放宽）：
 * 1. **只缓存读**：写路径一律不进缓存，写成功后由仓储层整体失效；
 * 2. **TTL 15 秒**：不是「永远有效」。跨设备写入、另一个标签页的改动
 *    最多迟 15 秒才看见——比让用户手动刷新便宜，也不会像 SWR 那样拖太久；
 * 3. **单飞**：同一个 key 并发只发一次请求（两个组件同时挂载是常态）。
 *
 * 失败不缓存：错误一旦被记住，用户重试也会拿到同一个错误，那是 bug。
 */

export const QUERY_CACHE_TTL_MS = 15_000;

interface Entry {
  at: number;
  value: unknown;
}

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

/**
 * 失效代数：清空缓存时 +1。
 * 已经飞在路上的请求回来时若代数变了，就**不写回**缓存——
 * 否则「写成功后清缓存」会被一个更早发出的读请求又填回旧值。
 */
let generation = 0;

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(",")}}`;
}

/** 拼缓存 key：参数按键名排序，`{a:1,b:2}` 与 `{b:2,a:1}` 命中同一条。 */
export function queryKey(scope: string, params?: unknown): string {
  return params === undefined ? scope : `${scope}:${stableStringify(params)}`;
}

/**
 * 清空缓存。写成功、切换数据源、离线队列有变化时都要调用。
 * 不取消在途请求（浏览器也取消不了），靠代数让它们回来时作废。
 */
export function invalidateQueryCache(): void {
  generation += 1;
  store.clear();
  inflight.clear();
}

/** 只给测试看：当前缓存条数与代数。 */
export function queryCacheStats(): { size: number; generation: number } {
  return { size: store.size, generation };
}

/**
 * 读缓存；没有或过期就调 `fn`。
 *
 * `now` 可注入，单测不必等真时间。
 */
export async function cachedQuery<T>(
  key: string,
  fn: () => Promise<T>,
  now: number = Date.now(),
): Promise<T> {
  const hit = store.get(key);
  if (hit && now - hit.at < QUERY_CACHE_TTL_MS) return hit.value as T;

  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const startGeneration = generation;
  const promise = fn().then(
    (value) => {
      // 时间戳记在**发起时**：调用方注入的 now 才可测，真实场景差值也可忽略。
      if (generation === startGeneration) store.set(key, { at: now, value });
      inflight.delete(key);
      return value;
    },
    (error: unknown) => {
      // 失败不缓存：让下一次重试真的再发一次
      inflight.delete(key);
      throw error;
    },
  );
  inflight.set(key, promise);
  return promise;
}

/*
 * 离线队列重放是绕过仓储层直接调适配器的写。
 * 它一变，缓存里的读就可能比云端旧——顺手清掉，别让「待同步 0」和旧列表同时出现。
 */
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("outbox:changed", () => invalidateQueryCache());
}
