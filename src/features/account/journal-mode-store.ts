"use client";

import { useSyncExternalStore } from "react";

import { isRemoteJournal } from "@/data/adapters";
import {
  classifyRefreshFailure,
  createSingleFlight,
  isSessionExpired,
  type RefreshErrorLike,
} from "@/lib/auth/refresh-guard";

import { countRecords, withoutDemoRecords } from "./journal-mode";

import type { JournalMode } from "./journal-mode";

/**
 * 「日志数据存在哪」的界面状态（M3-4）。
 *
 * 为什么不用 React Context：M3-4 第一次实现把 Provider 套在根布局上，
 * 把整棵树包进了一个客户端边界 —— e2e 里同一个 `data-*` 钩子会同时匹配到
 * 「上一页」和「当前页」两个节点（客户端导航时旧树没被替换掉）。
 * 这里改用**模块级小 store** + `useSyncExternalStore`：不产生任何包裹层，界面照旧。
 */
export interface JournalModeState {
  ready: boolean;
  mode: JournalMode;
  email: string | null;
  problem: string | null;
}

const INITIAL: JournalModeState = { ready: false, mode: "local", email: null, problem: null };

let state: JournalModeState = INITIAL;
const listeners = new Set<() => void>();
/** 只跑一次，但**要能被 await**：调用方可以反复 await 同一个结尾。 */
let inflight: Promise<void> | null = null;

function set(next: Partial<JournalModeState>): void {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export function getJournalModeState(): JournalModeState {
  return state;
}

/**
 * SSR / 水合首帧用的固定快照（M15-4 尾：`/journal/data` 的 React #418 修复）。
 *
 * 为什么不能用 `getJournalModeState` 当服务端快照：模块级 `state` 在客户端是共享的，
 * 页面刚加载时页头的 `AccountMenu` 会先跑 effect 触发 `initJournalMode()`；等流式渲染的
 * 正文水合时 `state` 可能已经变成 `ready:true, mode:"remote"`，而服务端 HTML 是
 * `ready:false, mode:"local"` 渲染的——于是 `MigrateToCloud` 从 null 变成一块面板、
 * 「删除我的全部记录」的说明从本机模式文案变成云端模式文案，触发 React #418 文本不匹配。
 * 服务端快照必须永远返回初始值；React 会在水合后自动比对客户端快照并重新渲染。
 */
export function getJournalModeServerSnapshot(): JournalModeState {
  return INITIAL;
}

export function subscribeJournalMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 只在客户端跑一次：读会话，决定用哪个适配器。
 *
 * 返回值可以 await —— 「谁先跑完」这件事必须能问：数据侧的读取如果抢在它前面，
 * 用的就是默认的本机适配器（2026-11-30 云端 e2e 抓到的真 bug，见 `useJournal.ts` 顶部注释）。
 */
export function initJournalMode(): Promise<void> {
  if (!inflight) inflight = runInitJournalMode();
  return inflight;
}

/** 等到「日志模式确认」为止；`initJournalMode()` 尚未被任何人调用时，由它来启动。 */
export function journalModeReady(): Promise<void> {
  return initJournalMode();
}

/**
 * 登录成功后重新判定一次（M7-1）。
 *
 * `initJournalMode()` 是单飞的：它跑完一次就不再重跑，所以验证码换到
 * 会话之后必须显式把单飞闸打开、状态退回「判定中」，否则页面还拿着
 * 登录前的本机适配器，用户会以为「登录了但数据没同步」。
 */
export async function refreshJournalMode(): Promise<void> {
  inflight = null;
  set({ ready: false, email: null, problem: null });
  await initJournalMode();
}

async function runInitJournalMode(): Promise<void> {
  try {
    const [{ getBrowserSupabase }, adapters, sync] = await Promise.all([
      import("@/lib/supabase/client"),
      import("@/data/adapters"),
      import("@/data/sync/queued-adapter"),
    ]);
    const client = getBrowserSupabase();

    if (!client) {
      adapters.useLocalJournal();
      set({ ready: true, mode: "local", email: null });
      return;
    }

    // 先读本地会话（`getSession()` 只读存储、断网也能读到），读不到才问服务器。
    // 断网时 `getUser()` 必然失败——若据此判「没登录」切回本机，离线写就会直接写本机、
    // 而不是进队列等联网，M3-4 的离线写穿等于白做。
    const { data: sessionData } = await client.auth.getSession();
    const session = sessionData.session;
    let email = session?.user?.email ?? null;
    if (!session?.user) {
      const { data, error } = await client.auth.getUser();
      if (error || !data.user) {
        adapters.useLocalJournal();
        set({ ready: true, mode: "local", email: null });
        return;
      }
      email = data.user.email ?? null;
    }

    /*
     * M7-3：会话快到期时主动刷一次，并区分「网络断了」与「refresh token 被拒」。
     *
     * 断网：继续走远端 + 离线队列（写会排队，联网后重放），不提示；
     * 被拒：继续走远端，但挂一条「登录已过期」——**绝不静默切回本机**，
     *       否则用户会以为云端记录全没了，而其实只是这台设备没权限了。
     * 单飞：一个页面里多处检查会话时只发一次刷新（refresh token 一次一换，
     * 并发刷新会让后到的拿着作废 token 把会话刷没）；跨标签页由 supabase-js
     * 自己的 navigator.locks 兜底。
     */
    let problem: string | null = null;
    if (session && isSessionExpired(session)) {
      const refreshOnce = createSingleFlight(() => client.auth.refreshSession());
      try {
        const { data: refreshed, error: refreshError } = await refreshOnce();
        const outcome = classifyRefreshFailure((refreshError ?? null) as RefreshErrorLike | null);
        if (outcome === "expired" || outcome === "unknown") {
          problem = "登录已过期：重新登录一次。云端记录还在，这次不会切回本机模式。";
        } else if (outcome === "ok") {
          email = refreshed.session?.user?.email ?? email;
        }
      } catch (cause: unknown) {
        // 刷新本身抛错（多半是网络）：按断网处理，不打扰用户
        if (classifyRefreshFailure({ message: cause instanceof Error ? cause.message : String(cause) }) !== "offline") {
          problem = "登录状态没刷新成功：先断网记录也能用，联网后如果还提示就重新登录。";
        }
      }
    }

    adapters.useRemoteJournal(client);
    // 云端写路径套上离线队列：断网时新增/删除/撤销先入队，联网自动重放
    const engine = await import("@/data/sync/sync-engine");
    const queued = sync.withOfflineQueue(adapters.getJournalAdapter());
    adapters.setJournalAdapter(queued);
    engine.startSync(queued);
    set({ ready: true, mode: "remote", email, problem });
  } catch (cause: unknown) {
    set({ ready: true, problem: cause instanceof Error ? cause.message : String(cause) });
  }
}

export async function signOutJournalMode(): Promise<void> {
  const [{ getBrowserSupabase }, adapters, engine] = await Promise.all([
    import("@/lib/supabase/client"),
    import("@/data/adapters"),
    import("@/data/sync/sync-engine"),
  ]);
  const client = getBrowserSupabase();
  if (client) await client.auth.signOut();
  engine.stopSync();
  adapters.useLocalJournal();
  set({ mode: "local", email: null });
}

/** 登录后把本机记录搬上云：返回条数，给界面写「已带入 N 条」。 */
export async function migrateLocalJournal(): Promise<{
  workouts: number;
  dietEntries: number;
  bodyMetrics: number;
  routines: number;
}> {
  const [{ getJournalStore }, adapters, { serializeJournal }] = await Promise.all([
    import("@/data/repositories/journal.local"),
    import("@/data/adapters"),
    import("@/data/storage/journal-transfer"),
  ]);
  const local = await getJournalStore();
  const movable = withoutDemoRecords(local);
  const counts = countRecords(movable);
  const summary = await adapters.getJournalAdapter().importJournalText(serializeJournal(movable));
  if (!summary.ok) throw new Error(summary.error);
  return counts;
}

export function useJournalMode(): JournalModeState & {
  isRemote: boolean;
  signOut: typeof signOutJournalMode;
  migrate: typeof migrateLocalJournal;
} {
  const snapshot = useSyncExternalStore(subscribeJournalMode, getJournalModeState, getJournalModeServerSnapshot);
  return {
    ...snapshot,
    isRemote: snapshot.mode === "remote" || isRemoteJournal(),
    signOut: signOutJournalMode,
    migrate: migrateLocalJournal,
  };
}

/**
 * 「删除我的全部记录」：本机 +（登录时）云端，两处都清。
 *
 * 为什么两处都清：用户说"删掉我的数据"时，指的是**他的数据**，不是"当前这个模式下看到的那一份"。
 * 只清本机会留下一份云端副本，只清云端会在下次打开时又从本机读回来——两种都算没删干净。
 *
 * 返回清掉的条数（本机那份的），给界面写一句有分量的话；
 * 云端条数不返回：删完再去数一遍意义不大，而且云端删除失败会直接抛错。
 */
export async function deleteEverything(): Promise<{ remote: boolean; cleared: number }> {
  const [adapters, storage, outbox] = await Promise.all([
    import("@/data/adapters"),
    import("@/data/storage/journal-storage"),
    import("@/data/sync/outbox-runner"),
  ]);
  const remote = adapters.isRemoteJournal();
  const local = storage.readStore();
  const cleared =
    Object.keys(local.workouts).length +
    Object.keys(local.dietEntries).length +
    Object.keys(local.bodyMetrics).length +
    Object.keys(local.routines).length;

  if (remote) await adapters.getJournalAdapter().clearJournal();
  storage.clearStore();
  // 队列也要一起清：断网时入队的操作若留着，恢复联网会把刚删掉的东西又写回云端
  outbox.clearOutbox();

  return { remote, cleared };
}
