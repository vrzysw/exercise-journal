#!/usr/bin/env node
/**
 * 线上冒烟：对线上站点（默认 https://www.exercise-journal.com）做可用性探测（M15-2）。
 *
 * 为什么需要它：
 *   真机「打开能看」是最低门槛，但不是「可验证」的门槛。这个脚本用纯 Node fetch
 *   （不装 Playwright、不需要登录、不碰数据库）逐个访问公开页面，确认：
 *   ① 状态码 200；② 不是 404/错误兜底页；③ 关键文案还在（页面没被换成空白壳）。
 *   由 .github/workflows/smoke-live.yml 每 30 分钟跑一次，结果进 GitHub Actions 记录。
 *
 * 用法：
 *   node scripts/smoke-live.mjs                        # 探测线上
 *   node scripts/smoke-live.mjs --base http://127.0.0.1:3100   # 探测本地
 *   node scripts/smoke-live.mjs --expect-build ec1fdd9 # 另核「线上构建号是否等于这个 commit」
 *   node scripts/smoke-live.mjs --json                 # 机器可读输出
 *
 * 退出码：0 全部通过；1 有失败（脚本本身出错也是 1）。
 * 边界：只测公开页面与 /api/health；登录、写入、数据库是另一层，见 docs/37-slo.md。
 */

const DEFAULT_BASE = "https://www.exercise-journal.com";

/** 公开页面 + 关键文案。文案只取「换版也不会改」的标题/固定句，避免文案迭代导致误报。 */
const PAGES = [
  { path: "/", markers: ["先读懂身体", "非医疗建议"] },
  { path: "/promo", markers: ["先读懂身体", "马上记一笔"] },
  { path: "/about", markers: ["关于这个网站", "「先查后练」工具"] },
  { path: "/muscles", markers: ["人体肌肉"] },
  { path: "/equipment", markers: ["健身器械"] },
  { path: "/exercises", markers: ["动作库"] },
  { path: "/nutrition", markers: ["健身用餐"] },
  { path: "/journal/new", markers: ["记一笔"] },
  { path: "/journal", markers: ["健身日志"] },
  { path: "/privacy", markers: ["隐私说明"] },
  { path: "/terms", markers: ["使用条款"] },
  { path: "/disclaimer", markers: ["免责声明"] },
];

// 只认「可见 HTML 里的 h1」——Next 的 404 边界在每页的 RSC 载荷里也会出现一次
// 转义后的同一句文案（\\\"children\\\"），所以不能只搜正文，否则每页都会被误判成 404。
const NOT_FOUND_MARKER = ">这页还没长出来。</h1>";
const TOTAL_TIMEOUT_MS = 20000;

function parseArgs(argv) {
  const out = { base: DEFAULT_BASE, json: false, expectBuild: null, timeoutMs: TOTAL_TIMEOUT_MS };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--base") out.base = argv[++i];
    else if (a === "--json") out.json = true;
    else if (a === "--expect-build") out.expectBuild = argv[++i];
    else if (a === "--help" || a === "-h") {
      console.log("node scripts/smoke-live.mjs [--base URL] [--expect-build <sha7>] [--json]");
      process.exit(0);
    } else {
      throw new Error(`未知参数：${a}`);
    }
  }
  out.base = out.base.replace(/\/+$/, "");
  return out;
}

async function fetchText(url, timeoutMs) {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: { "user-agent": "exercise-smoke-live/1.0" },
    });
    const body = await res.text();
    return { status: res.status, body, url: res.url, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const results = [];
  const first = await fetchText(`${args.base}/`, args.timeoutMs).catch((e) => ({ error: String(e) }));
  if (first.error) {
    throw new Error(`连不上 ${args.base}/：${first.error}`);
  }

  // 根域 → www 的跳转（仅当 base 是 www.* 时检查；这是 Vercel 的 308，别被改坏）。
  let redirect = null;
  try {
    const u = new URL(args.base);
    if (u.hostname.startsWith("www.")) {
      const apex = u.hostname.slice(4);
      const r = await fetch(`https://${apex}/`, { redirect: "manual", signal: AbortSignal.timeout(args.timeoutMs) });
      const loc = r.headers.get("location") ?? "";
      redirect = { ok: r.status === 308 && loc.startsWith(`https://${u.hostname}`), status: r.status, location: loc };
    }
  } catch (e) {
    redirect = { ok: false, status: 0, location: "", error: String(e) };
  }

  for (const page of PAGES) {
    const started = Date.now();
    try {
      const r = await fetchText(`${args.base}${page.path}`, args.timeoutMs);
      const missing = page.markers.filter((m) => !r.body.includes(m));
      const looks404 = r.body.includes(NOT_FOUND_MARKER);
      const ok = r.status === 200 && missing.length === 0 && !looks404;
      results.push({
        path: page.path,
        ok,
        status: r.status,
        ms: Date.now() - started,
        detail: ok ? "" : [
          r.status !== 200 ? `HTTP ${r.status}` : "",
          missing.length ? `缺文案：${missing.join(" / ")}` : "",
          looks404 ? "命中 404 兜底页" : "",
        ].filter(Boolean).join("；"),
      });
    } catch (e) {
      results.push({ path: page.path, ok: false, status: 0, ms: Date.now() - started, detail: String(e) });
    }
  }

  // 健康检查：既验 200，也读构建号。
  let health = null;
  try {
    const r = await fetchText(`${args.base}/api/health`, args.timeoutMs);
    let json = null;
    try { json = JSON.parse(r.body); } catch { /* 下面按失败记 */ }
    const ok = r.status === 200 && json?.ok === true && typeof json?.version === "string";
    health = { ok, status: r.status, ms: r.ms, version: json?.version ?? null, build: json?.build ?? null, detail: ok ? "" : `HTTP ${r.status}，响应不是合法 health JSON` };
    results.push({ path: "/api/health", ok, status: r.status, ms: r.ms, detail: health.detail });
  } catch (e) {
    health = { ok: false, version: null, build: null };
    results.push({ path: "/api/health", ok: false, status: 0, ms: 0, detail: String(e) });
  }

  let buildNotice = null;
  if (args.expectBuild && health?.build && health.build !== args.expectBuild) {
    // 推送后 Vercel 部署有几十秒延迟：定期巡检撞上部署窗口属正常，只提示不判失败；
    // 发布后「线上是否等于刚推的 commit」以 runbook 里的人工核对为准。
    buildNotice = `构建号不一致：线上 ${health.build}，期望 ${args.expectBuild}（部署窗口内属正常）`;
  }

  const failed = results.filter((r) => !r.ok);
  const allOk = failed.length === 0 && (redirect === null || redirect.ok);

  if (args.json) {
    console.log(JSON.stringify({ base: args.base, ok: allOk, redirect, health, buildNotice, results }, null, 2));
  } else {
    console.log(`线上冒烟 · ${args.base} · ${new Date().toISOString()}`);
    for (const r of results) {
      console.log(`${r.ok ? "✓" : "✗"} ${r.path.padEnd(14)} ${String(r.status).padEnd(4)} ${String(r.ms).padStart(5)}ms${r.detail ? `  ${r.detail}` : ""}`);
    }
    if (redirect) console.log(`${redirect.ok ? "✓" : "✗"} 根域→www 跳转  ${redirect.status} → ${redirect.location || "(无 Location)"}`);
    if (health?.version) console.log(`  health: v${health.version} · build ${health.build ?? "?"}`);
    if (buildNotice) console.log(`  ! ${buildNotice}`);
    console.log(allOk ? `全部通过（${results.length} 项）` : `失败 ${failed.length} 项 / 共 ${results.length} 项`);
  }
  process.exit(allOk ? 0 : 1);
}

main().catch((e) => {
  console.error(`冒烟脚本出错：${e?.message ?? e}`);
  process.exit(1);
});
