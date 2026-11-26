import { EMPTY_JOURNAL_STORE, type JournalStore } from "@/domain";

/**
 * 日志域的持久化适配器（目前是 localStorage）。
 *
 * 为什么单独一个文件、而不是直接写在 repository 里：
 *   repository 负责"业务语义"（新建训练、按日期排序、算总容量），
 *   这里只负责"把这些字节放到哪儿"。将来换 IndexedDB 或 Supabase，
 *   改这一个文件，repository 的签名一个字不用动。
 *
 * key 带版本号：结构一旦改形状，旧数据不该被硬解析成新结构，
 * 换 key 等于自动丢弃旧数据，比写迁移函数便宜得多（原型阶段这是正确取舍）。
 */
export const JOURNAL_STORAGE_KEY = "exercise.journal.v1";

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    // 隐私模式 / 被策略禁用时 localStorage 访问会抛错
    return null;
  }
}

/**
 * 把任意形状的对象收紧成 JournalStore，缺字段用空对象补齐。
 *
 * 训练记录与身体指标额外补 `revision`：M2-1 之前写下的数据没有这个字段，
 * 读进来时补 1。不做一次性的"整体重写迁移"是故意的——
 * 迁移函数一旦失败，整份日志就没了；按条补齐是惰性的、可重复的，
 * 代价只是"第一次保存时版本号从 1 变 2"，与人无害。
 */
function coerce(value: unknown): JournalStore {
  if (!value || typeof value !== "object") return EMPTY_JOURNAL_STORE;
  const raw = value as Partial<JournalStore>;
  const workouts = raw.workouts && typeof raw.workouts === "object" ? raw.workouts : {};
  const bodyMetrics = raw.bodyMetrics && typeof raw.bodyMetrics === "object" ? raw.bodyMetrics : {};
  const routines = raw.routines && typeof raw.routines === "object" ? raw.routines : {};
  return {
    version: typeof raw.version === "number" ? raw.version : 1,
    workouts: withRevision(workouts),
    dietEntries: raw.dietEntries && typeof raw.dietEntries === "object" ? raw.dietEntries : {},
    bodyMetrics: withRevision(bodyMetrics),
    // M2-4 之前没有 routines 这一栏：老 store 读进来是 {}，不报错、不需要迁移
    routines: withRevision(routines),
  };
}

/**
 * 惰性补 `revision`（M2-1b 立的地基，M2-3 起身体指标也用它）。
 *
 * 为什么不做一次性整体迁移：迁移函数只要失败一次，整份日志就没了；
 * 按条补齐是可重复的、失败也只影响当条。
 */
function withRevision<T extends { revision?: number }>(items: Record<string, T>): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [id, item] of Object.entries(items)) {
    next[id] = { ...item, revision: typeof item.revision === "number" ? item.revision : 1 };
  }
  return next;
}

/**
 * 读取整份 store。
 * 解析失败时**返回空 store 而不是抛错**：一条坏数据不该让整个日志页白屏，
 * 用户下一次写入就会把坏数据覆盖掉——这是原型阶段最省事也最不吓人的处理。
 */
export function readStore(): JournalStore {
  const ls = storage();
  if (!ls) return EMPTY_JOURNAL_STORE;
  const raw = ls.getItem(JOURNAL_STORAGE_KEY);
  if (!raw) return EMPTY_JOURNAL_STORE;
  try {
    return coerce(JSON.parse(raw));
  } catch {
    return EMPTY_JOURNAL_STORE;
  }
}

/**
 * 一次写入的结果。为什么不让 writeStore 直接 throw：
 *   "写不进去"有两种命运完全不同的情况——
 *   · 播种示例数据：失败就失败，页面照样能看（不该拦人）；
 *   · 用户刚填完一条训练：必须当场告诉他没存上，否则他关掉页面就真的丢了。
 *   由调用方按语义决定要不要抛，存储层只负责如实汇报。
 */
export type WriteOutcome = "ok" | "unavailable" | "quota";

export function writeStore(store: JournalStore): WriteOutcome {
  const ls = storage();
  // 服务端渲染、隐私模式、站点数据被禁用：这里返回 unavailable，由上层决定说不说
  if (!ls) return "unavailable";
  try {
    ls.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(store));
    return "ok";
  } catch {
    // 配额满（Safari 无痕 / 存满了）：不炸页面，如实汇报
    return "quota";
  }
}

export function clearStore(): void {
  try {
    storage()?.removeItem(JOURNAL_STORAGE_KEY);
  } catch {
    // 受限环境里连 removeItem 都会抛：清理是尽力而为，不能把调用方带崩
  }
}

/**
 * 「是否已经播过种子数据」的标记，单独一个 key。
 * 为什么不看 store 是否为空来判断：用户完全可能把示例数据全删掉，
 * 那种情况下再把示例塞回来，等于跟用户抢方向盘。播过就不再播。
 */
const SEED_FLAG_KEY = "exercise.journal.seeded";

export function isSeeded(): boolean {
  try {
    return storage()?.getItem(SEED_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

export function markSeeded(): void {
  try {
    storage()?.setItem(SEED_FLAG_KEY, "1");
  } catch {
    // 标记写不进去的后果只是"下次可能重播示例"，比让首次访问报错轻得多
  }
}

/** 服务端渲染时没有 localStorage，用它区分"真的空"和"读不到" */
export const hasLocalStorage = (): boolean => storage() !== null;
