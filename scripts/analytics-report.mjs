#!/usr/bin/env node
/**
 * 匿名访问统计的周报脚本（M15-1）。
 *
 * 用法：
 *   node scripts/analytics-report.mjs                 # 看全部历史
 *   node scripts/analytics-report.mjs --since 2026-12-15   # 从某天 00:00（北京时间）起
 *   node scripts/analytics-report.mjs --json          # 输出原始 JSON（贴进 docs/41 台账用）
 *   npm run analytics:report -- --since 2026-12-15
 *
 * 数据来源：Supabase RPC `analytics_summary`（0006_analytics.sql）。
 * 只需要 `.env.local` 里的 `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`
 * （anon 只能通过 RPC 拿到汇总计数，读不到明细行）。
 *
 * 口径提醒（与迁移里的 SQL 注释一致）：
 * - 访客 = 窗口内出现过任意事件的匿名 id 去重数；
 * - 试记 = 窗口内有 `workout_logged` 的匿名 id 数（新建了一条训练记录）；
 * - 登录 = 窗口内有 `login` 的匿名 id 数；
 * - 二记 = 窗口内 `workout_logged` 事件 ≥2 次，或事件里带的 total ≥2 的匿名 id 数；
 * - 归因 = 每个匿名 id 取窗口内**最近一次**带 utm_campaign 的事件来分桶，没有的记 (direct)。
 */

import { readFileSync, existsSync } from "node:fs";

function loadEnv() {
  const out = {};
  if (existsSync(".env.local")) {
    for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const idx = trimmed.indexOf("=");
      if (idx <= 0) continue;
      out[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
    }
  }
  return {
    url: (process.env.NEXT_PUBLIC_SUPABASE_URL || out.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, ""),
    key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || out.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  };
}

function parseArgs(argv) {
  const args = { json: false, since: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--json") args.json = true;
    else if (argv[i] === "--since") args.since = argv[i + 1] ?? null;
    else if (argv[i].startsWith("--since=")) args.since = argv[i].slice("--since=".length);
  }
  return args;
}

/** `2026-12-15` 按北京时间当天 0 点算；完整的 ISO 时间原样送。 */
function toSinceIso(raw) {
  if (!raw) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const d = new Date(dateOnly ? `${raw}T00:00:00+08:00` : raw);
  if (Number.isNaN(d.getTime())) {
    console.error(`--since 看不懂：${raw}（要 2026-12-15 或完整 ISO 时间）`);
    process.exit(1);
  }
  return d.toISOString();
}

function pct(numerator, denominator) {
  if (!denominator) return "—";
  return `${Math.round((numerator / denominator) * 100)}%`;
}

function fmtTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  // 都按北京时间显示，免得和用户对不上
  return d.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false });
}

function printReport(data, sinceLabel) {
  const events = data.events ?? {};
  const byCampaign = Array.isArray(data.by_campaign) ? data.by_campaign : [];
  const lines = [];
  lines.push("");
  lines.push("匿名访问统计（M15-1）");
  lines.push(`窗口：${sinceLabel ?? "全部历史"}`);
  lines.push(`生成时间：${fmtTime(data.until)}`);
  lines.push("");
  lines.push("四个问题");
  lines.push(`  1) 本周多少人          ${data.visitors ?? 0} 人（匿名 id 去重）`);
  lines.push(`  2) 多少人试记          ${data.trial ?? 0} 人（占访客 ${pct(data.trial ?? 0, data.visitors ?? 0)}）`);
  lines.push(`  3) 多少人登录          ${data.login ?? 0} 人（占访客 ${pct(data.login ?? 0, data.visitors ?? 0)}）`);
  lines.push(`  4) 多少人记了第二次    ${data.second ?? 0} 人（占试记 ${pct(data.second ?? 0, data.trial ?? 0)}）`);
  lines.push("");
  lines.push(`事件明细：page_view ${events.page_view ?? 0} · workout_logged ${events.workout_logged ?? 0} · login ${events.login ?? 0}`);
  lines.push("");
  if (byCampaign.length === 0) {
    lines.push("按来源归因：还没有数据（或窗口内没有事件）。");
  } else {
    lines.push("按来源归因（每篇笔记一条 utm_campaign）");
    const pad = (s, n) => String(s).padEnd(n, " ");
    lines.push(`  ${pad("campaign", 22)} ${pad("source", 14)} ${pad("访客", 5)} ${pad("试记", 5)} ${pad("登录", 5)} ${pad("二记", 5)}`);
    for (const row of byCampaign) {
      lines.push(
        `  ${pad(row.campaign ?? "(direct)", 22)} ${pad(row.source || "—", 14)} ${pad(row.visitors ?? 0, 5)} ${pad(row.trial ?? 0, 5)} ${pad(row.login ?? 0, 5)} ${pad(row.second ?? 0, 5)}`,
      );
    }
  }
  lines.push("");
  console.log(lines.join("\n"));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { url, key } = loadEnv();
  if (!url || !key) {
    console.error("缺少 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY（看 .env.local）。");
    process.exit(1);
  }
  const sinceIso = toSinceIso(args.since);
  const body = sinceIso ? { p_since: sinceIso } : {};

  let res;
  try {
    res = await fetch(`${url}/rest/v1/rpc/analytics_summary`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    console.error(`连不上 Supabase：${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const text = await res.text();
  if (!res.ok) {
    console.error(`analytics_summary 调用失败（HTTP ${res.status}）：${text.slice(0, 300)}`);
    if (/could not find the function|PGRST202|does not exist/i.test(text)) {
      console.error("提示：0006 迁移可能还没在数据库上执行（supabase/migrations/0006_analytics.sql）。");
    }
    process.exit(1);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    console.error(`返回不是 JSON：${text.slice(0, 200)}`);
    process.exit(1);
  }

  if (args.json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  const sinceLabel = sinceIso
    ? `${fmtTime(sinceIso)} 起${args.since && /^\d{4}-\d{2}-\d{2}$/.test(args.since) ? `（${args.since} 当天 0 点，北京时间）` : ""}`
    : null;
  printReport(data, sinceLabel);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.stack || err.message : String(err));
  process.exit(1);
});
