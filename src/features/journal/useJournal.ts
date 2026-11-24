"use client";

import { useCallback, useEffect, useState } from "react";
import type { BodyMetric, DietLogEntry, WorkoutLog } from "@/domain";
import {
  ensureSeeded,
  listBodyMetrics,
  listDietEntries,
  listWorkouts,
} from "@/data/repositories";

/**
 * 日志数据的读取钩子。
 *
 * 为什么必须有它：localStorage 只有浏览器有，服务端渲染阶段读不到，
 * 所以日志页不能是 Server Component 直接 await 仓储——那会在构建期拿空数据，
 * 客户端也不刷新。这里的做法是：服务端渲染骨架，客户端挂载后再读。
 *
 * 代价：首屏有一次短暂空白（loading）。原型阶段可以接受；
 * 将来上真后端时把数据放进 Server Component 或 RSC + cache 更合适。
 */

export function useWorkouts() {
  const [items, setItems] = useState<readonly WorkoutLog[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    await ensureSeeded();
    setItems(await listWorkouts());
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, loading, reload };
}

export function useBodyMetrics() {
  const [items, setItems] = useState<readonly BodyMetric[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    await ensureSeeded();
    setItems(await listBodyMetrics());
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, loading, reload };
}

export function useDietEntries() {
  const [items, setItems] = useState<readonly DietLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    await ensureSeeded();
    setItems(await listDietEntries());
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, loading, reload };
}
