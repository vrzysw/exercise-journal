#!/usr/bin/env node
/**
 * 官方 API 接入前置自检（只读：不发布、不写入平台、不打印任何凭证值）。
 *
 * 用法：
 *   node scripts/check-official-api.mjs            # 打印自检结果
 *   node scripts/check-official-api.mjs --write    # 同时写 promo/publish/readiness.json
 *
 * 检查内容：
 *   1) 各平台凭证是否已配置（只显示 已配置/缺失，不显示值；从 .env.local 或环境变量读取）
 *   2) 官方端点网络可达性（自动探测系统 IE 代理 / HTTP(S)_PROXY，curl.exe 走代理探测）
 *   3) 给出下一步：还缺什么、去看哪份指南
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const WRITE = process.argv.includes("--write");

function parseEnvText(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

function loadEnv() {
  const env = {};
  for (const f of [".env.local", ".env"]) {
    const p = path.join(ROOT, f);
    if (fs.existsSync(p)) Object.assign(env, parseEnvText(fs.readFileSync(p, "utf8")));
  }
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && v !== "") env[k] = v;
  }
  return env;
}

function detectProxy(env) {
  const fromEnv = env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy || "";
  if (fromEnv) return { proxy: fromEnv, source: "env" };
  try {
    const out = execFileSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const enabled = /ProxyEnable\s+REG_DWORD\s+0x1/i.test(out);
    const m = /ProxyServer\s+REG_SZ\s+(\S+)/i.exec(out);
    if (enabled && m) {
      const v = m[1].trim();
      const url = /^[a-z]+:\/\//i.test(v) ? v : `http://${v}`;
      return { proxy: url, source: "windows-ie" };
    }
  } catch {
    /* registry unavailable: fall through */
  }
  return { proxy: "", source: "none" };
}

function probe(url, proxy) {
  const args = ["-s", "-o", process.platform === "win32" ? "NUL" : "/dev/null", "-w", "%{http_code}", "--max-time", "15"];
  if (proxy) args.push("-x", proxy);
  args.push(url);
  try {
    const code = execFileSync("curl.exe", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return { url, status: code || "000", reachable: !!code && code !== "000" };
  } catch {
    return { url, status: "000", reachable: false };
  }
}

const env = loadEnv();
const { proxy, source: proxySource } = detectProxy(env);

const PLATFORMS = [
  {
    id: "x",
    name: "X / Twitter",
    required: ["X_CLIENT_ID", "X_CLIENT_SECRET", "X_REDIRECT_URI"],
    endpoints: [
      { label: "X API（api.x.com）", url: "https://api.x.com/2/openapi.json" },
      { label: "媒体上传（upload.twitter.com）", url: "https://upload.twitter.com/1.1/media/upload.json" },
    ],
    guide: "promo/publish/README.md →「一、X / Twitter」",
  },
  {
    id: "youtube",
    name: "YouTube",
    required: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI"],
    endpoints: [
      { label: "YouTube Data API（googleapis.com）", url: "https://www.googleapis.com/youtube/v3/videos?part=id" },
      { label: "Google OAuth（oauth2.googleapis.com）", url: "https://oauth2.googleapis.com/token" },
    ],
    guide: "promo/publish/README.md →「二、YouTube」",
  },
  {
    id: "tiktok",
    name: "TikTok",
    required: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"],
    endpoints: [{ label: "TikTok Open API", url: "https://open.tiktokapis.com/v2/user/info/" }],
    guide: "promo/publish/README.md →「三、TikTok / Instagram」",
  },
  {
    id: "instagram",
    name: "Instagram（Meta Graph）",
    required: ["META_ACCESS_TOKEN", "IG_USER_ID"],
    endpoints: [{ label: "Meta Graph API（graph.facebook.com）", url: "https://graph.facebook.com/v21.0/me" }],
    guide: "promo/publish/README.md →「三、TikTok / Instagram」",
  },
];

const report = { checkedAt: new Date().toISOString(), proxy: proxy || null, proxySource, platforms: [], summary: {} };

console.log(`官方 API 接入前置自检 · ${report.checkedAt}`);
console.log(`代理：${proxy ? `${proxy}（${proxySource}）` : "未检测到代理（直连）"}`);
console.log("");

const lines = [];
for (const p of PLATFORMS) {
  const missing = p.required.filter((k) => !env[k]);
  const credsOk = missing.length === 0;
  const eps = p.endpoints.map((e) => ({ ...e, ...probe(e.url, proxy) }));
  const reachable = eps.every((e) => e.reachable);
  report.platforms.push({
    id: p.id,
    name: p.name,
    credentials: { ok: credsOk, missing },
    endpoints: eps,
    reachable,
    guide: p.guide,
  });
  console.log(`【${p.name}】`);
  console.log(`  凭证：${credsOk ? "已配置 ✅" : `缺失（需要：${missing.join(", ")}）`}`);
  for (const e of eps) console.log(`  网络：${e.label} → ${e.status} ${e.reachable ? "✓" : "✗"}`);
  if (eps.some((e) => !e.reachable)) console.log(`  ⚠ 不可达：检查代理（当前 ${proxy || "无"}）是否在运行`);
  console.log(`  接入指南：${p.guide}`);
  console.log("");
  lines.push(p);
}

const ready = report.platforms.filter((p) => p.credentials.ok).map((p) => p.name);
const reachableAny = report.platforms.some((p) => p.reachable);
report.summary = {
  credentialsConfigured: ready,
  credentialsMissing: report.platforms.filter((p) => !p.credentials.ok).map((p) => p.name),
  networkOk: reachableAny,
  canAutoPublishNow: ready.length > 0,
};
console.log("—— 结论 ——");
console.log(`可立即接入发布的平台：${ready.length ? ready.join("、") : "无（尚未配置任何平台凭证）"}`);
console.log(`网络：${reachableAny ? "经代理可达官方接口 ✅" : "官方接口不可达 ✗（先确认代理在运行）"}`);
console.log("说明：本脚本只做检查，不会发帖。凭证请填到仓库根目录 .env.local（已被 git 忽略），不要发到聊天里。");
console.log("最快路径：先接 X + YouTube（都在 promo/publish/README.md 里，按步骤 5–10 分钟拿 Client ID/Secret）。");

if (WRITE) {
  const out = path.join(ROOT, "promo", "publish", "readiness.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`已写入 ${path.relative(ROOT, out)}`);
}
