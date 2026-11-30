"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { BodyMetric, DietLogEntry, WorkoutLog } from "@/domain";
import { isRemoteJournal } from "@/data/adapters";
import {
  ensureSeeded,
  listBodyMetrics,
  listDietEntries,
  listWorkouts,
} from "@/data/repositories";
import { getJournalModeState, subscribeJournalMode } from "@/features/account";

/**
 * 日志数据的读取钩子。
 *
 * 为什么必须有它：localStorage 只有浏览器有，服务端渲染阶段读不到，
 * 所以日志页不能是 Server Component 直接 await 仓储——那会在构建期拿空数据，
 * 客户端也不刷新。这里的做法是：服务端渲染骨架，客户端挂载后再读。
 *
 * 代价：首屏有一次短暂空白（loading）。原型阶段可以接受；
 * 将来上真后端时把数据放进 Server Component 或 RSC + cache 更合适。
 *
 * ⚠️ 必须等「日志模式确认」之后再读（2026-11-30 云端 e2e 抓到的真 bug）：
 * `initJournalMode()` 是异步的（动态 import + `getSession()`），而这里的 `useEffect`
 * 一挂载就跑，谁先完成不确定。抢在前面那次读会用**默认的本机适配器**，结果是
 * 「页头已经显示邮箱（云端模式），列表里却是三条本机示例训练」，而且切到云端之后
 * 没有任何东西触发重读。于是：① 没有 ready 就不读；② 模式变了重读一次。
 */

/** 订阅「日志模式」：数据源换了，读出来的东西就该跟着换。 */
function useJournalModeGate(): { ready: boolean; mode: string } {
  const state = useSyncExternalStore(subscribeJournalMode, getJournalModeState, getJournalModeState);
  return { ready: state.ready, mode: state.mode };
}

/**
 * 播种示例数据只在**本机模式**做。
 *
 * 云端模式下播种等于往 localStorage 塞三条 demo- 训练：列表读云端所以看不见，
 * 但概览页的「当前含示例数据」角标与「清空全部日志」还挂在那儿，用户会以为云端有这些记录。
 */
async function seedIfLocal(): Promise<void> {
  if (isRemoteJournal()) return;
  await ensureSeeded();
}

export function useWorkouts() {
  const [items, setItems] = useState<readonly WorkoutLog[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  const reload = useCallback(async () => {
    setLoading(true);
    await seedIfLocal();
    setItems(await listWorkouts());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void reload();
  }, [ready, mode, reload]);

  return { items, loading, reload };
}

export function useBodyMetrics() {
  const [items, setItems] = useState<readonly BodyMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  const reload = useCallback(async () => {
    setLoading(true);
    await seedIfLocal();
    setItems(await listBodyMetrics());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void reload();
  }, [ready, mode, reload]);

  return { items, loading, reload };
}

export function useDietEntries() {
  const [items, setItems] = useState<readonly DietLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  const reload = useCallback(async () => {
    setLoading(true);
    await seedIfLocal();
    setItems(await listDietEntries());
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void reload();
  }, [ready, mode, reload]);

  return { items, loading, reload };
}

/**
 * 只读、**不播种**的训练记录。
 *
 * 为什么要单独一个：`useWorkouts` 会先 `ensureSeeded()`——在日志页那是应该的，
 * 但动作详情页属于知识库，用户只是来查一个动作怎么做，不该顺手往 localStorage 里
 * 塞三条示例训练。查资料留下数据，是那种「用着用着就被污染」的小毛病。
 *
 * 同样要等模式确认：否则云端模式下打开动作详情，读的是本机那份（通常是空的）。
 */
export function useStoredWorkouts() {
  const [items, setItems] = useState<readonly WorkoutLog[]>([]);
  const [loading, setLoading] = useState(true);
  const { ready, mode } = useJournalModeGate();

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    setLoading(true);
    void (async () => {
      const next = await listWorkouts();
      if (!alive) return;
      setItems(next);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [ready, mode]);

  return { items, loading };
}
