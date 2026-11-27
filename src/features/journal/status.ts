/**
 * 日志的「今日状态」派生：不新增任何存储字段，全部从已有训练记录现算。
 *
 * 为什么不在 store 里存一个 lastTrainedAt：那是冗余字段，只要有一条记录被删、
 * 被撤销、被导入覆盖，它就会和真实数据对不上——派生永远是对的，缓存的字段会撒谎。
 */

export interface StatusLog {
  date: string;
  sets: readonly { reps: number; weightKg: number }[];
}

export interface JournalStatus {
  /** 最近一次训练的日期（本地日历日字面量），没有记录时为 null */
  lastDate: string | null;
  /** 距「今天」的天数：今天练过 = 0，昨天 = 1；没有记录或日期坏掉为 null */
  daysSince: number | null;
  /** 本周（周一起算）的训练次数 */
  weekCount: number;
  /** 本周总容量（reps × weight 求和，取整） */
  weekVolumeKg: number;
  /** 历史总次数 */
  totalCount: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` → 自 1970-01-01 起的天数；格式不对返回 null（宁可不算，也不猜） */
export function isoToDayNumber(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const t = Date.UTC(year, month - 1, day);
  if (Number.isNaN(t)) return null;
  return Math.round(t / DAY_MS);
}

/**
 * 本周一（ISO 周：周一为一周开始）。
 * 用 UTC 的日历算术，不做时区换算——`date` 存的就是用户眼里的那一天。
 */
export function mondayOf(iso: string): string | null {
  const dn = isoToDayNumber(iso);
  if (dn === null) return null;
  const dow = new Date(dn * DAY_MS).getUTCDay(); // 0=周日 … 6=周六
  const backToMonday = dow === 0 ? 6 : dow - 1;
  return new Date((dn - backToMonday) * DAY_MS).toISOString().slice(0, 10);
}

export function deriveJournalStatus(logs: readonly StatusLog[], today: string): JournalStatus {
  const todayDn = isoToDayNumber(today);
  const monday = mondayOf(today);
  const mondayDn = monday === null ? null : isoToDayNumber(monday);

  let lastDn: number | null = null;
  let weekCount = 0;
  let weekVolumeKg = 0;
  let totalCount = 0;

  for (const log of logs) {
    const dn = isoToDayNumber(log.date);
    if (dn === null) continue;
    totalCount += 1;
    if (lastDn === null || dn > lastDn) lastDn = dn;
    if (mondayDn !== null && todayDn !== null && dn >= mondayDn && dn <= todayDn) {
      weekCount += 1;
      for (const s of log.sets) {
        if (Number.isFinite(s.reps) && Number.isFinite(s.weightKg)) {
          weekVolumeKg += s.reps * s.weightKg;
        }
      }
    }
  }

  return {
    lastDate: lastDn === null ? null : new Date(lastDn * DAY_MS).toISOString().slice(0, 10),
    daysSince: lastDn === null || todayDn === null ? null : todayDn - lastDn,
    weekCount,
    weekVolumeKg: Math.round(weekVolumeKg),
    totalCount,
  };
}

/**
 * 一行人话。
 * 「今天已经练过」比「0 天前」自然，「还没记过」比「上次训练 null」诚实。
 */
export function describeJournalStatus(status: JournalStatus): string {
  if (status.totalCount === 0) return "还没有记录，先记一笔";
  const week = `本周 ${status.weekCount} 次`;
  if (status.daysSince === null) return week;
  if (status.daysSince === 0) return `今天已经练过 · ${week}`;
  if (status.daysSince === 1) return `昨天练的 · ${week}`;
  return `上次训练在 ${status.daysSince} 天前 · ${week}`;
}
