/**
 * 把一次训练导出成 `.ics`（iCalendar），交给系统日历。
 *
 * 三个刻意的选择：
 * 1. **全天事件**（`DTSTART;VALUE=DATE`）——记录里只有日期没有时刻，
 *    硬编一个「19:00」等于替用户编造信息；全天事件的时间语义是「这天有这件事」。
 * 2. **DESCRIPTION 里放组次摘要**，不放 HTML：日历客户端各不相同，纯文本最不容易变形。
 * 3. **手写序列化，不引 iCalendar 库**：需要的只是 VEVENT 的几个字段，
 *    而库会把「一行最多 75 字节」这类细节藏起来，出问题时反而难查。
 */

export interface WorkoutIcsInput {
  id: string;
  /** `YYYY-MM-DD`（本地日历日字面量） */
  date: string;
  sessionName: string;
  /** 时长；记录里可能是 null（用户没填），那就干脆不写这一行，不编数字 */
  durationMin: number | null;
  /** 每组的可读描述，例如「1. 杠铃卧推 60 kg × 8」 */
  lines: readonly string[];
  /** 生成时间，默认现在；测试里传固定值 */
  now?: string;
}

/** RFC 5545 的文本转义：反斜杠、分号、逗号、换行 */
export function icsEscape(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/**
 * 一行最多 75 个八位组，超出用「空格 + 续行」折行（RFC 5545 §3.1）。
 * 用 TextEncoder 而不是 Buffer：这个文件会被客户端组件 import，Buffer 在浏览器里不存在。
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const bytes = encoder.encode(line);
  if (bytes.length <= 75) return line;

  const out: string[] = [];
  let start = 0;
  let limit = 75;
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length);
    // 不要把一个多字节字符劈成两半：往回退到 UTF-8 首字节
    while (end > start && end < bytes.length && (bytes[end] & 0xc0) === 0x80) end -= 1;
    out.push(decoder.decode(bytes.subarray(start, end)));
    start = end;
    limit = 74; // 续行前面要加一个空格，占 1 个字节
  }
  return out.join("\r\n ");
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `2026-11-24` → `20261124`；格式不对就抛（导出一个坏日历比不导出更糟） */
function compactDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`日期格式不对：${iso}`);
  return iso.replace(/-/g, "");
}

/** `2026-11-24` → `20261125`（全天事件的 DTEND 是「次日」，即不包含） */
function nextDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = Date.UTC(y, m - 1, d) + 24 * 60 * 60 * 1000;
  const dt = new Date(t);
  return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}`;
}

function stampUtc(now: string): string {
  // 接受 ISO 时间戳或 `YYYY-MM-DD`，输出 `YYYYMMDDTHHMMSSZ`
  const date = new Date(now);
  if (Number.isNaN(date.getTime())) throw new Error(`时间戳不对：${now}`);
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function buildWorkoutIcs(input: WorkoutIcsInput): string {
  const description = [
    ...(input.durationMin === null ? [] : [`训练时长 ${input.durationMin} 分钟`]),
    ...input.lines,
    "由 EXERCISE 健身日志导出（本应用仅供学习与训练参考，非医疗建议）",
  ].join("\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//EXERCISE//Journal//ZH-CN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${input.id}@exercise.local`,
    `DTSTAMP:${stampUtc(input.now ?? new Date().toISOString())}`,
    `DTSTART;VALUE=DATE:${compactDate(input.date)}`,
    `DTEND;VALUE=DATE:${nextDay(input.date)}`,
    `SUMMARY:${icsEscape(input.sessionName)}`,
    `DESCRIPTION:${icsEscape(description)}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  // RFC 5545 要求 CRLF 换行，末尾也要有一个
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
