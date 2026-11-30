import { journalModeReady } from "@/features/account";

/**
 * 读日志数据前，先等「日志模式」确认。
 *
 * 为什么需要（2026-11-30 云端 e2e 抓到的真 bug）：`initJournalMode()` 是异步的
 * （动态 import + `getSession()`），而组件挂载时的读一插就发。谁先完成不确定——
 * 抢在前面那次读会用**默认的本机适配器**，于是云端模式下打开 `/journal/workout/<id>`
 * 会显示「这条记录不存在」，而那条记录其实已经在云端了。
 *
 * 用法：
 *   const found = await readAfterMode(() => getWorkoutById(id));
 *
 * 为什么是显式包一层而不是改仓储：`src/data` 不许依赖 `src/features`（分层纪律），
 * 而「模式」本来就属于界面层的事，所以门开在调用处。
 */
export async function readAfterMode<T>(read: () => Promise<T>): Promise<T> {
  await journalModeReady();
  return read();
}
