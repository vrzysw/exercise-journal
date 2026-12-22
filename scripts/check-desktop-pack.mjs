#!/usr/bin/env node
/**
 * check-desktop-pack.mjs — 「EXERCISE多平台推广」桌面发布包发布前自检（只读）
 *
 * 用法：node scripts/check-desktop-pack.mjs
 *   - 默认检查 `~/Desktop/EXERCISE多平台推广`；可用环境变量 DESKTOP_PACK 覆盖
 * 检查项：
 *   1) 结构：顶层文档 / 5 个日期文件夹 / 10 个平台文件夹 / 文案.md / 素材
 *   2) 文案里的素材引用是否都能在包内找到（含 `a ~ b` 范围写法）
 *   3) 链接策略（docs/48 §4.3）：禁外链平台不得出现网址/站名；可放外链平台的站内链接必须带 utm_source
 *   4) 红线词（联系方式、绝对化/医效用语）只检查「可复制内容」块（代码块 / 引用块 / 粘贴段），不误报说明文字
 *   5) 每个平台文案含免责声明
 *   6) 桌面素材与仓库 promo/multiplatform 源文件逐字节一致（SHA-256）
 *   7) 6 条视频实际时长 vs 文案宣称时长（ffprobe，±0.8s）
 *   8) X thread 每条加权长度 ≤ 280（URL 按 23 字符算）
 * 只读：不改任何文件；有 FAIL 时 exit 1。
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const DESKTOP = process.env.DESKTOP_PACK || path.join(os.homedir(), "Desktop", "EXERCISE多平台推广");
const REPO_PROMO = path.join(ROOT, "promo", "multiplatform");

const fails = [];
const warns = [];
const notes = [];
const fail = (m) => fails.push(m);
const warn = (m) => warns.push(m);
const note = (m) => notes.push(m);

const read = (p) => fs.readFileSync(p, "utf8");
const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const exists = (p) => fs.existsSync(p);

/* ---------------- 平台配置 ---------------- */
// extract: fences=围栏代码块；quotes=引用块（> ...）；section:<标题前缀>=该小节正文
const PLATFORMS = [
  { key: "douyin", dir: "01_D1_12-23_周三_抖音+X", folder: "抖音", repo: "douyin", link: "no", extract: "fences" },
  { key: "x", dir: "01_D1_12-23_周三_抖音+X", folder: "X-Twitter", repo: "x", link: "utm", extract: "quotes" },
  { key: "bilibili", dir: "02_D2_12-24_周四_B站+TikTok", folder: "B站", repo: "bilibili", link: "utm", extract: "fences" },
  { key: "tiktok", dir: "02_D2_12-24_周四_B站+TikTok", folder: "TikTok", repo: "tiktok", link: "no", extract: "fences" },
  { key: "weibo", dir: "03_D3_12-25_周五_微博+Instagram", folder: "微博", repo: "weibo", link: "utm", extract: "fences" },
  { key: "instagram", dir: "03_D3_12-25_周五_微博+Instagram", folder: "Instagram", repo: "instagram", link: "no", extract: "fences" },
  { key: "zhihu", dir: "04_D4_12-26_周六_知乎+YouTube", folder: "知乎", repo: "zhihu", link: "utm", extract: "fences" },
  { key: "youtube", dir: "04_D4_12-26_周六_知乎+YouTube", folder: "YouTube", repo: "youtube", link: "utm", extract: "fences" },
  { key: "shipinhao", dir: "05_D5_12-27_周日_数据好再发_视频号+Threads", folder: "视频号", repo: "douyin", link: "no", extract: "section:## 2) 正文（直接粘贴）" },
  { key: "threads", dir: "05_D5_12-27_周日_数据好再发_视频号+Threads", folder: "Threads", repo: "x", link: "utm", extract: "quotes" },
];

const TOP_DOCS = ["00_先看这里.md", "00_发布清单与数据回填.md", "00_合规红线.md"];

/* ---------------- 提取「可复制内容块」 ---------------- */
function extractPaste(text, extract) {
  if (extract === "fences") {
    return [...text.matchAll(/```[a-zA-Z]*\n([\s\S]*?)```/g)].map((m) => m[1].trim()).filter(Boolean);
  }
  if (extract === "quotes") {
    const blocks = [];
    let cur = [];
    for (const line of text.split(/\r?\n/)) {
      if (/^>\s?/.test(line)) {
        cur.push(line.replace(/^>\s?/, ""));
      } else {
        if (cur.length) blocks.push(cur.join("\n").trim());
        cur = [];
      }
    }
    if (cur.length) blocks.push(cur.join("\n").trim());
    return blocks.filter(Boolean);
  }
  if (extract.startsWith("section:")) {
    const head = extract.slice("section:".length);
    const lines = text.split(/\r?\n/);
    const i = lines.findIndex((l) => l.startsWith(head));
    if (i < 0) return [];
    const out = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (/^## /.test(lines[j])) break;
      out.push(lines[j]);
    }
    return [out.join("\n").trim()].filter(Boolean);
  }
  return [];
}

/* ---------------- 规则 ---------------- */
const CONTACT_RE = /微信|微信号|vx|VX|QQ号|QQ群|手机号|二维码|扫码|加群|加我/;
const CLAIM_RE = /最好|最有效|最灵|唯一|治愈|根治|包瘦|7\s*天见效|权威认证|医生推荐|第一品牌|No\.1|100%有效|保证有效|包治|第一(?!次|个|条|天|周|步|眼|层)/;
const DISCLAIMER_RE = /非医疗建议|not medical advice|不是教练|不是医生|问医生|ask a doctor/i;

// 桌面包里个别素材是跨平台复用的（build-desktop-pack.mjs 的映射），不是「源目录同名文件」
const ASSET_ALIAS = {
  "instagram/reel-cover.png": "tiktok/cover.png",
};

function checkPaste(p, blocks) {
  const paste = blocks.join("\n\n");
  // 联系方式
  const c = paste.match(CONTACT_RE);
  if (c) fail(`${p}: 可复制内容里出现联系方式/导流词「${c[0]}」`);
  // 绝对化 / 医效
  const cl = paste.match(CLAIM_RE);
  if (cl) fail(`${p}: 可复制内容里出现红线词「${cl[0]}」`);
  // 链接
  const urls = paste.match(/https?:\/\/[^\s)）"'`，。；;]+/g) || [];
  const sj = urls.filter((u) => /exercise-journal\.com/i.test(u));
  if (p.link === "no") {
    if (urls.length || /www\.|exercise-journal\.com/i.test(paste)) {
      fail(`${p.key}: 该平台禁外链，但可复制内容里出现网址：${(urls[0] || "exercise-journal.com")}`);
    }
  } else {
    for (const u of sj) {
      if (!/[?&]utm_source=[a-z0-9_]+/i.test(u)) fail(`${p.key}: 站内链接缺少 utm_source → ${u}`);
    }
    if (sj.length === 0) warn(`${p.key}: 可复制内容里没找到站内链接（确认是有意不放）`);
  }
  // 裸站名（非 URL 的 exercise-journal.com）
  const bare = paste.replace(/https?:\/\/[^\s)）"'`，。；;]+/g, "");
  if (/exercise-journal\.com/i.test(bare)) fail(`${p.key}: 可复制内容里有裸站名（没带 https/utm）`);
  return { blockCount: blocks.length, charCount: paste.length, urlCount: urls.length, siteUrlCount: sj.length };
}

/* ---------------- 主流程 ---------------- */
console.log(`\n== EXERCISE 多平台发布包 · 发布前自检 ==`);
console.log(`桌面包: ${DESKTOP}`);
console.log(`仓库源: ${REPO_PROMO}\n`);

if (!exists(DESKTOP)) {
  fail(`桌面包不存在：${DESKTOP}`);
  console.log(fails.map((f) => `FAIL ${f}`).join("\n"));
  process.exit(1);
}

/* 1) 结构 */
for (const d of TOP_DOCS) if (!exists(path.join(DESKTOP, d))) fail(`缺少顶层文档：${d}`);
const dayDirs = [...new Set(PLATFORMS.map((p) => p.dir))];
for (const d of dayDirs) if (!exists(path.join(DESKTOP, d))) fail(`缺少日期文件夹：${d}`);
if (!exists(path.join(DESKTOP, "06_D6-D7_复盘", "复盘模板.md"))) fail("缺少 06_D6-D7_复盘/复盘模板.md");

const allFiles = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walk(fp);
    else allFiles.push(fp);
  }
})(DESKTOP);
note(`桌面包文件总数：${allFiles.length}`);

/* 2-5) 逐平台检查 */
const summary = [];
for (const p of PLATFORMS) {
  const copyPath = path.join(DESKTOP, p.dir, p.folder, "文案.md");
  if (!exists(copyPath)) {
    fail(`${p.key}: 缺少 ${p.dir}/${p.folder}/文案.md`);
    continue;
  }
  const text = read(copyPath);
  const blocks = extractPaste(text, p.extract);
  if (blocks.length === 0) {
    fail(`${p.key}: 未提取到可复制内容（extract=${p.extract}）`);
    continue;
  }
  const r = checkPaste(p, blocks);
  // 免责声明
  if (!DISCLAIMER_RE.test(text)) fail(`${p.key}: 文案里没有免责声明（非医疗建议/不是教练/问医生…）`);

  // 素材引用
  const folder = path.dirname(copyPath);
  const refs = new Set();
  for (const m of text.matchAll(/`([^`\n]*\.(?:png|mp4)[^`\n]*)`/g)) {
    const raw = m[1].trim();
    if (raw.includes(" ")) {
      // 可能是 `a.png ~ b.png`
      for (const tok of raw.match(/[^\s~]+\.(?:png|mp4)/g) || []) refs.add(tok);
    } else refs.add(raw);
  }
  let missing = 0;
  for (const ref of refs) {
    if (ref.includes("..") || ref.startsWith("/") || /^[a-z]+:\/\//.test(ref)) {
      fail(`${p.key}: 文案引用了包外路径：${ref}`);
      continue;
    }
    // 只认包内相对引用（含目录）；纯文件名如 cover.png 可能出现在「封面选 cover.png」的表述里，按 视频/ 或 图文/ 再试
    const cands = [path.join(folder, ref), path.join(folder, "图文", ref), path.join(folder, "视频", ref)];
    if (!cands.some(exists)) {
      fail(`${p.key}: 素材引用找不到：${ref}`);
      missing++;
    }
  }
  summary.push({ ...p, ...r, refCount: refs.size, missing });
}
if (summary.length) {
  console.log("平台                可复制块  字数  站内链接  素材引用  结果");
  for (const s of summary) {
    console.log(
      `${s.key.padEnd(18)} ${String(s.blockCount).padStart(4)}  ${String(s.charCount).padStart(6)}  ${String(s.siteUrlCount).padStart(4)}  ${String(s.refCount).padStart(6)}    ${s.missing ? "见 FAIL" : "OK"}`
    );
  }
  console.log("");
}

/* 6) 素材与仓库源一致 */
const assetPairs = [];
for (const p of PLATFORMS) {
  const folder = path.join(DESKTOP, p.dir, p.folder);
  for (const sub of ["图文", "视频"]) {
    const d = path.join(folder, sub);
    if (!exists(d)) continue;
    for (const f of fs.readdirSync(d)) {
      if (!/\.(png|mp4)$/i.test(f)) continue;
      const aliasSrc = ASSET_ALIAS[`${p.key}/${f}`];
      const src = aliasSrc ? path.join(REPO_PROMO, aliasSrc) : path.join(REPO_PROMO, p.repo, f);
      assetPairs.push({ key: p.key, repo: p.repo, f, desk: path.join(d, f), src, aliasSrc });
    }
  }
}
let syncOk = 0;
for (const a of assetPairs) {
  if (!exists(a.src)) {
    warn(`${a.key}: 桌面素材 ${a.f} 在仓库 promo/multiplatform/${a.aliasSrc || `${a.repo}/` + a.f} 找不到源文件`);
    continue;
  }
  if (sha(a.desk) !== sha(a.src)) fail(`${a.key}: 桌面素材与源文件不一致（需重跑 build-desktop-pack）：${a.f}`);
  else syncOk++;
}
note(`桌面素材与仓库源逐字节一致：${syncOk}/${assetPairs.length}`);

/* 7) 视频时长 */
const VIDEOS = [
  ["douyin", "douyin", "video.mp4", 61.5],
  ["bilibili", "bilibili", "video.mp4", 71.5],
  ["tiktok", "tiktok", "video.mp4", 41.6],
  ["instagram", "instagram", "reel.mp4", 34.9],
  ["youtube", "youtube", "short.mp4", 53.7],
  ["youtube", "youtube", "long.mp4", 83.6],
];
let ffprobe = "ffprobe";
try {
  execFileSync(ffprobe, ["-version"], { stdio: "ignore" });
} catch {
  const alt = path.join(process.env.LOCALAPPDATA || "", "Programs", "ffmpeg", "bin", "ffprobe.exe");
  if (exists(alt)) ffprobe = alt;
}
for (const [key, repo, f, expected] of VIDEOS) {
  const vp = path.join(REPO_PROMO, repo, f);
  if (!exists(vp)) {
    fail(`视频缺失：promo/multiplatform/${repo}/${f}`);
    continue;
  }
  let dur = NaN;
  try {
    dur = Number(execFileSync(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nk=1:nw=1", vp], { encoding: "utf8" }).trim());
  } catch {
    warn(`ffprobe 读取失败：${repo}/${f}`);
    continue;
  }
  const ok = Math.abs(dur - expected) <= 0.8;
  note(`视频时长 ${key}/${f}：实测 ${dur.toFixed(2)}s，文案宣称 ${expected}s ${ok ? "✓" : "✗"}`);
  if (!ok) fail(`视频时长与文案不符：${key}/${f} 实测 ${dur.toFixed(2)}s vs 宣称 ${expected}s`);
}

/* 8) X thread 长度（桌面文案，已含 UTM，与线上实际发的一致） */
{
  const xp = path.join(DESKTOP, "01_D1_12-23_周三_抖音+X", "X-Twitter", "文案.md");
  if (exists(xp)) {
    const t = read(xp);
    const seg = (t.split("## 1) Thread 正文")[1] || "").split("## 2)")[0];
    const posts = seg
      .split(/\*\*Post \d+[^*]*\*\*/)
      .slice(1)
      .map((s) => s.split(/\r?\n/).filter((l) => /^>\s?/.test(l)).map((l) => l.replace(/^>\s?/, "")).join("\n").replace(/\n{2,}/g, "\n").trim())
      .filter(Boolean);
    if (posts.length !== 5) fail(`X thread 应 5 条，实际提取到 ${posts.length} 条`);
    posts.forEach((p, i) => {
      const weighted = p.replace(/https?:\/\/\S+/g, "x".repeat(23));
      const w = weighted.length;
      note(`X Post ${i + 1}：加权 ${w} 字符（原始 ${p.length}）${w <= 280 ? "✓" : "✗"}`);
      if (w > 280) fail(`X Post ${i + 1} 超过 280 字符：加权 ${w}`);
    });
    if (!/utm_source=x/.test(posts.join("\n"))) fail("X thread 里没有 utm_source=x 的站内链接");
  }
}

/* 回填表覆盖 10 平台 */
{
  const bp = path.join(DESKTOP, "00_发布清单与数据回填.md");
  if (exists(bp)) {
    const t = read(bp);
    for (const n of ["抖音", "X", "TikTok", "Instagram", "YouTube", "B站", "微博", "知乎", "视频号", "Threads"]) {
      if (!t.includes(n)) fail(`00_发布清单与数据回填.md 没有覆盖到：${n}`);
    }
  }
}

/* ---------------- 输出 ---------------- */
for (const n of notes) console.log(`· ${n}`);
if (warns.length) {
  console.log(`\nWARN（${warns.length}）`);
  for (const w of warns) console.log(`  ! ${w}`);
}
if (fails.length) {
  console.log(`\nFAIL（${fails.length}）`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  console.log(`\n结论：未通过（${fails.length} 项失败）——先修再发。`);
  process.exit(1);
}
console.log(`\n结论：全部通过 ✓（${summary.length} 个平台、${allFiles.length} 个文件、${syncOk} 个素材校验一致）`);
