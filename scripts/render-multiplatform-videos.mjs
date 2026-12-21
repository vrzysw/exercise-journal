/**
 * 多平台推广 · 短视频渲染（2026-12-22）。
 *
 * 一条视频 = 若干 scene：Playwright 逐帧截图（JPEG 24fps）+ edge-tts 英文/中文配音 + ffmpeg 合成 H.264。
 * 场景里每条口播决定该场景时长（TTS 时长 + 0.55s 留白）；文字用 .a 类做逐条入场（由 window.__t(p) 驱动）。
 *
 * 产出：
 *   promo/multiplatform/douyin/video.mp4        1080×1920 中文（抖音）
 *   promo/multiplatform/tiktok/video.mp4        1080×1920 英文（TikTok）
 *   promo/multiplatform/instagram/reel.mp4      1080×1920 英文（IG Reel）
 *   promo/multiplatform/youtube/short.mp4       1080×1920 英文（YouTube Shorts）
 *   promo/multiplatform/youtube/long.mp4        1920×1080 英文（YouTube 长版）
 *   promo/multiplatform/bilibili/video.mp4      1920×1080 中文（B站）
 *
 * 依赖：ffmpeg/ffprobe、Playwright(msedge)、edge_tts（TTS_PY 指定 python，默认 DSH 剪映运行时）。
 * 用法：node scripts/render-multiplatform-videos.mjs [douyin tiktok instagram youtube-short youtube-long bilibili]
 */
import { chromium } from "playwright";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const TMP = "promo/_tmp";
const AUDIO = `${TMP}/audio`;
const TTS_TXT = `${TMP}/tts`;
const FRAMES = `${TMP}/frames`;
for (const d of [AUDIO, TTS_TXT, FRAMES]) mkdirSync(d, { recursive: true });

const CHANNEL = process.env.PLAYWRIGHT_CHANNEL ?? "msedge";
const FPS = 24;
const ORANGE = "#ff5a1f";
const HEI = `"Microsoft YaHei", "PingFang SC", "SimHei", sans-serif`;
const SANS = `"Segoe UI", ${HEI}`;
const DISPLAY = `"Segoe UI", ${HEI}`;
const TTS_PY =
  process.env.TTS_PY ??
  path.join(process.env.USERPROFILE ?? "", "OneDrive", "文档", "deepseek-harness", "default-workspace", "mcp-runtime", "jianying", "Scripts", "python.exe");

const photo = (id) => `.cache/xhs-photos/${id}.jpg`;
const shot = (p) => p.startsWith(".") || p.startsWith("public/") ? p : `.cache/mp-shots/${p}.png`;
const uri = (p) => {
  const abs = path.resolve(p);
  const mime = abs.endsWith(".jpg") || abs.endsWith(".jpeg") ? "image/jpeg" : "image/png";
  return `data:${mime};base64,${readFileSync(abs).toString("base64")}`;
};
const imgTag = (p, style = "") => `<img src="${uri(p)}" style="${style}">`;

/* ------------------------------------------------------------------ */
/* TTS / audio helpers                                                 */
/* ------------------------------------------------------------------ */
const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 4).join(" ")}… failed: ${(r.stderr || r.stdout || "").slice(-400)}`);
  return r.stdout || "";
};
const probeDur = (file) => parseFloat(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).trim());

const ttsCache = new Map();
const makeTts = (id, text, voice, rate) => {
  const key = `${id}`;
  if (ttsCache.has(key)) return ttsCache.get(key);
  const out = `${AUDIO}/${id}.mp3`;
  if (!existsSync(out) || statSync(out).size < 800) {
    const tf = `${TTS_TXT}/${id}.txt`;
    writeFileSync(tf, text, "utf8");
    run(TTS_PY, ["scripts/tts-edge.py", tf, voice, rate, out], { cwd: process.cwd() });
    if (!existsSync(out) || statSync(out).size < 800) throw new Error(`TTS 生成失败：${id}`);
  }
  const dur = probeDur(out);
  ttsCache.set(key, { out, dur });
  return ttsCache.get(key);
};

/* ------------------------------------------------------------------ */
/* HTML primitives                                                     */
/* ------------------------------------------------------------------ */
const htmlDoc = (w, h, css, body) => `<!doctype html><html><head><meta charset="utf-8"><style>
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:${w}px;height:${h}px;overflow:hidden;background:#0b0a09;-webkit-font-smoothing:antialiased}
  body{font-family:${SANS};color:#f3efe6}
  ${css}
</style></head><body>${body}<script>
  window.__t = function(p){
    document.documentElement.style.setProperty('--p', p);
    var els = document.querySelectorAll('.a');
    for (var i=0;i<els.length;i++){
      var st = els[i].getAttribute('data-st'); st = st === null ? i*0.12 : parseFloat(st);
      var e = Math.max(0, Math.min(1, (p - st) / 0.09));
      e = 1 - Math.pow(1-e, 3);
      els[i].style.opacity = e;
      if (els[i].getAttribute('data-nomove') === null) els[i].style.transform = 'translateY(' + ((1-e)*30) + 'px)';
    }
  };
  window.__t(0);
</script></body></html>`;

const vCss = `
  .scene{position:relative;width:1080px;height:1920px;overflow:hidden;background:#0b0a09}
  .bg{position:absolute;inset:0;overflow:hidden}
  .bg img{width:100%;height:100%;object-fit:cover;display:block;transform:scale(calc(1.05 + 0.07*var(--p,0)));transform-origin:50% 45%;will-change:transform}
  .veil{position:absolute;inset:0}
  .top{position:absolute;left:64px;right:64px;top:84px;display:flex;justify-content:space-between;align-items:center;z-index:8}
  .brand{display:flex;gap:12px;align-items:center;font-size:29px;font-weight:800;letter-spacing:.2em}
  .brand i{width:20px;height:20px;background:${ORANGE};display:block}
  .tag{font-size:25px;letter-spacing:.15em;color:rgba(243,239,230,.8);font-weight:700}
  .a{opacity:0;will-change:transform,opacity}
  .chip{display:inline-flex;align-items:center;gap:10px;background:${ORANGE};color:#0b0a09;font-weight:900;font-size:36px;padding:13px 28px;border-radius:10px;letter-spacing:.02em}
  .k{font-size:34px;letter-spacing:.2em;font-weight:800;color:#ffd27a;margin-bottom:22px}
  .h{font-weight:900;font-size:120px;line-height:1.05;letter-spacing:-.01em;text-shadow:0 6px 0 rgba(0,0,0,.25),0 14px 44px rgba(0,0,0,.55);font-family:${DISPLAY}}
  .h em{font-style:normal;color:${ORANGE}}
  .h .y{color:#ffd23f}
  .s{margin-top:28px;font-size:45px;line-height:1.42;font-weight:600;color:#f6efe2;text-shadow:0 2px 12px rgba(0,0,0,.7)}
  .s b{color:#ffd27a}
  .foot{position:absolute;left:64px;right:64px;bottom:70px;display:flex;justify-content:space-between;font-size:24px;color:rgba(243,239,230,.62);z-index:8;letter-spacing:.02em}
  .foot b{color:#fff}
  .steps{margin-top:34px}
  .stp{display:flex;gap:20px;font-size:46px;line-height:1.34;font-weight:600;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.7);margin-top:20px}
  .stp .sn{font-weight:900;font-style:italic;font-size:54px;color:#ffb26b;min-width:44px;line-height:1.15}
  .skip{margin-top:34px;display:inline-block;background:rgba(255,90,31,.94);color:#0b0a09;font-weight:900;font-size:42px;padding:15px 28px;border-radius:14px;line-height:1.3}
  .rows{margin-top:40px;display:flex;flex-direction:column;gap:20px}
  .row{display:flex;align-items:center;gap:24px;background:rgba(14,12,10,.74);border:1px solid rgba(255,255,255,.16);border-radius:22px;padding:28px 34px}
  .row .n{font-style:italic;font-weight:900;font-size:52px;color:#ffb26b;min-width:72px;line-height:1}
  .row .nm{font-size:50px;font-weight:900;font-family:${HEI}}
  .row .tg{margin-top:6px;font-size:29px;color:#ffd27a;font-weight:700}
  .pills{margin-top:30px;display:flex;gap:14px;flex-wrap:wrap}
  .pill{border:2px solid rgba(255,255,255,.42);border-radius:999px;padding:11px 24px;font-size:30px;font-weight:700;background:rgba(8,7,6,.45)}
  .pill.o{background:${ORANGE};border-color:${ORANGE};color:#0b0a09;font-weight:900}
  .frame{position:absolute;border-radius:16px;overflow:hidden;border:1px solid #3b352e;background:#12100e;box-shadow:0 30px 70px rgba(0,0,0,.6)}
  .frame img{display:block;width:100%;height:auto}
`;

/* vertical templates */
const vTop = (tag) => `<div class="top"><div class="brand"><i></i>EXERCISE</div><div class="tag">${tag}</div></div>`;
const vFoot = (extra = "非医疗建议") => `<div class="foot"><span><b>EXERCISE</b> · 健身知识库</span><span>${extra}</span></div>`;

const vHook = ({ p, pos = "50% 30%", tag, kicker, title, sub, sticker = "", stickerPos = "right:70px;top:190px", veil, foot }) => htmlDoc(1080, 1920, vCss, `
  <div class="scene">
    <div class="bg">${imgTag(photo(p), `object-position:${pos}`)}</div>
    <div class="veil" style="background:${veil ?? "linear-gradient(180deg, rgba(8,7,6,.62) 0%, rgba(8,7,6,.10) 32%, rgba(8,7,6,.70) 58%, rgba(8,7,6,.98) 100%)"}"></div>
    ${vTop(tag)}
    ${sticker ? `<div class="a" data-st="0.35" data-nomove="1" style="position:absolute;${stickerPos};font-size:132px;line-height:1;z-index:6;filter:drop-shadow(0 8px 16px rgba(0,0,0,.35))">${sticker}</div>` : ""}
    <div style="position:absolute;left:64px;right:64px;bottom:190px;z-index:6">
      <div class="a" data-st="0.0"><span class="chip">${kicker}</span></div>
      <div class="a" data-st="0.04" style="margin-top:34px"><div class="h">${title}</div></div>
      <div class="a" data-st="0.12"><div class="s">${sub}</div></div>
    </div>
    ${vFoot(foot)}
  </div>`);

const vList = ({ p, pos = "50% 35%", tag, kicker, title, rows, foot }) => htmlDoc(1080, 1920, vCss, `
  <div class="scene">
    <div class="bg">${imgTag(photo(p), `object-position:${pos}`)}</div>
    <div class="veil" style="background:linear-gradient(180deg, rgba(8,7,6,.62) 0%, rgba(8,7,6,.56) 26%, rgba(8,7,6,.88) 48%, rgba(8,7,6,.985) 100%)"></div>
    ${vTop(tag)}
    <div style="position:absolute;left:64px;right:64px;bottom:180px;z-index:6">
      <div class="a" data-st="0.0"><div class="k">${kicker}</div></div>
      <div class="a" data-st="0.03"><div class="h" style="font-size:104px">${title}</div></div>
      <div class="rows">
        ${rows.map((r, i) => `<div class="row a" data-st="${0.08 + i * 0.09}"><div class="n">0${i + 1}</div><div><div class="nm">${r.name}</div><div class="tg">${r.target}</div></div></div>`).join("")}
      </div>
    </div>
    ${vFoot(foot)}
  </div>`);

const vStep = ({ p, pos = "50% 30%", tag, idx, name, target, steps, skip, foot, chipLabel = "" }) => htmlDoc(1080, 1920, vCss, `
  <div class="scene">
    <div class="bg">${imgTag(photo(p), `object-position:${pos}`)}</div>
    <div class="veil" style="background:linear-gradient(180deg, rgba(8,7,6,.58) 0%, rgba(8,7,6,.08) 26%, rgba(8,7,6,.66) 48%, rgba(8,7,6,.985) 78%, rgba(8,7,6,1) 100%)"></div>
    ${vTop(tag)}
    <div style="position:absolute;left:64px;right:64px;bottom:170px;z-index:6">
      <div class="a" data-st="0.0"><span class="chip">0${idx} / 3${chipLabel}</span></div>
      <div class="a" data-st="0.02" style="margin-top:30px"><div class="h" style="font-size:146px;line-height:1.02">${name}</div></div>
      <div class="a" data-st="0.04" style="margin-top:12px;font-size:38px;letter-spacing:.1em;color:#ffd27a;font-weight:800;text-shadow:0 2px 10px rgba(0,0,0,.6)">${target}</div>
      <div class="steps">
        ${steps.map((s, i) => `<div class="stp a" data-st="${0.07 + i * 0.07}"><span class="sn">${i + 1}</span><span>${s}</span></div>`).join("")}
      </div>
      <div class="a" data-st="0.3"><div class="skip">✕ ${skip}</div></div>
    </div>
    ${vFoot(foot)}
  </div>`);

const vCta = ({ p, pos = "50% 35%", tag, kicker, title, sub, pills, sticker = "", stickerPos = "right:70px;top:200px", veil, foot }) => htmlDoc(1080, 1920, vCss, `
  <div class="scene">
    <div class="bg">${imgTag(photo(p), `object-position:${pos}`)}</div>
    <div class="veil" style="background:${veil ?? "linear-gradient(180deg, rgba(8,7,6,.66) 0%, rgba(8,7,6,.22) 30%, rgba(8,7,6,.78) 56%, rgba(8,7,6,.99) 100%)"}"></div>
    ${vTop(tag)}
    ${sticker ? `<div class="a" data-st="0.3" data-nomove="1" style="position:absolute;${stickerPos};font-size:132px;line-height:1;z-index:6">${sticker}</div>` : ""}
    <div style="position:absolute;left:64px;right:64px;bottom:180px;z-index:6">
      <div class="a" data-st="0.0"><div class="k">${kicker}</div></div>
      <div class="a" data-st="0.03"><div class="h" style="font-size:100px">${title}</div></div>
      <div class="a" data-st="0.1"><div class="s" style="font-size:42px">${sub}</div></div>
      <div class="a" data-st="0.16"><div class="pills">${pills.map((c, i) => `<span class="pill ${i === 0 ? "o" : ""}">${c}</span>`).join("")}</div></div>
    </div>
    ${vFoot(foot)}
  </div>`);

const vShowcase = ({ tag, kicker, title, frames, bullets, foot, bg = "#0b0a09" }) => htmlDoc(1080, 1920, vCss + `
  .scene{background:radial-gradient(700px 520px at 82% 6%, rgba(255,90,31,.20), transparent 70%), ${bg}}
  .grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px),linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px);background-size:64px 64px}
  .bul{margin-top:26px;display:flex;flex-direction:column;gap:14px}
  .bul div{font-size:38px;line-height:1.36;font-weight:600;color:#f3efe6;display:flex;gap:16px}
  .bul div b{color:#ffb26b;font-weight:900;font-style:italic}
`, `
  <div class="scene">
    <div class="grid"></div>
    ${vTop(tag)}
    <div style="position:absolute;left:64px;right:64px;top:170px;z-index:6">
      <div class="a" data-st="0.0"><div class="k">${kicker}</div></div>
      <div class="a" data-st="0.03"><div class="h" style="font-size:96px">${title}</div></div>
    </div>
    ${frames.map((f, i) => `<div class="frame a" data-st="${0.08 + i * 0.07}" style="${f.style}">${imgTag(shot(f.src))}</div>`).join("")}
    <div style="position:absolute;left:64px;right:64px;bottom:150px;z-index:6">
      ${bullets ? `<div class="bul">${bullets.map((b, i) => `<div class="a" data-st="${0.3 + i * 0.06}"><b>0${i + 1}</b><span>${b}</span></div>`).join("")}</div>` : ""}
    </div>
    ${vFoot(foot)}
  </div>`);

/* horizontal templates */
const hCss = `
  .scene{position:relative;width:1920px;height:1080px;overflow:hidden;background:#0b0a09}
  .bg{position:absolute;inset:0;overflow:hidden}
  .bg img{width:100%;height:100%;object-fit:cover;display:block;transform:scale(calc(1.04 + .06*var(--p,0)));transform-origin:50% 40%}
  .veil{position:absolute;inset:0}
  .top{position:absolute;left:96px;right:96px;top:56px;display:flex;justify-content:space-between;align-items:center;z-index:8}
  .brand{display:flex;gap:12px;align-items:center;font-size:28px;font-weight:800;letter-spacing:.2em}
  .brand i{width:20px;height:20px;background:${ORANGE};display:block}
  .tag{font-size:24px;letter-spacing:.14em;color:rgba(243,239,230,.78);font-weight:700}
  .a{opacity:0;will-change:transform,opacity}
  .chip{display:inline-flex;align-items:center;gap:10px;background:${ORANGE};color:#0b0a09;font-weight:900;font-size:34px;padding:12px 26px;border-radius:10px;letter-spacing:.02em}
  .k{font-size:32px;letter-spacing:.2em;font-weight:800;color:#ffd27a;margin-bottom:20px}
  .h{font-weight:900;font-size:122px;line-height:1.04;letter-spacing:-.01em;text-shadow:0 6px 0 rgba(0,0,0,.25),0 14px 44px rgba(0,0,0,.55);font-family:${DISPLAY}}
  .h em{font-style:normal;color:${ORANGE}}
  .h .y{color:#ffd23f}
  .s{margin-top:26px;font-size:40px;line-height:1.42;font-weight:600;color:#f6efe2;text-shadow:0 2px 12px rgba(0,0,0,.7)}
  .s b{color:#ffd27a}
  .foot{position:absolute;left:96px;right:96px;bottom:44px;display:flex;justify-content:space-between;font-size:23px;color:rgba(243,239,230,.6);z-index:8;letter-spacing:.02em}
  .foot b{color:#fff}
  .split{position:absolute;inset:0;display:flex;z-index:3}
  .ph{position:relative;width:44%;height:100%;overflow:hidden;background:#151311}
  .ph img{width:100%;height:100%;object-fit:cover;display:block;transform:scale(calc(1.05 + .07*var(--p,0)));transform-origin:50% 40%}
  .ph::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg, rgba(8,7,6,0) 55%, rgba(11,10,9,.95) 100%)}
  .tx{flex:1;padding:120px 84px 110px 56px;display:flex;flex-direction:column;justify-content:center;background:#0b0a09}
  .steps{margin-top:30px}
  .stp{display:flex;gap:18px;font-size:40px;line-height:1.34;font-weight:600;color:#fff;margin-top:18px}
  .stp .sn{font-weight:900;font-style:italic;font-size:46px;color:#ffb26b;min-width:40px;line-height:1.15}
  .skip{margin-top:30px;display:inline-block;background:rgba(255,90,31,.94);color:#0b0a09;font-weight:900;font-size:36px;padding:13px 24px;border-radius:12px;line-height:1.3}
  .frame{position:absolute;border-radius:16px;overflow:hidden;border:1px solid #3b352e;background:#12100e;box-shadow:0 30px 70px rgba(0,0,0,.6)}
  .frame img{display:block;width:100%;height:auto}
  .bul{margin-top:26px;display:flex;flex-direction:column;gap:14px}
  .bul div{font-size:36px;line-height:1.36;font-weight:600;color:#f3efe6;display:flex;gap:16px}
  .bul div b{color:#ffb26b;font-weight:900;font-style:italic}
  .grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.04) 1px, transparent 1px),linear-gradient(90deg, rgba(255,255,255,.04) 1px, transparent 1px);background-size:72px 72px}
`;
const hTop = (tag) => `<div class="top"><div class="brand"><i></i>EXERCISE</div><div class="tag">${tag}</div></div>`;
const hFoot = (extra = "free · no signup · not medical advice") => `<div class="foot"><span><b>EXERCISE</b> · 健身知识库 · 先读懂身体，再动。</span><span>${extra}</span></div>`;

const hHook = ({ p, pos = "50% 30%", tag, kicker, title, sub }) => htmlDoc(1920, 1080, hCss, `
  <div class="scene">
    <div class="bg">${imgTag(photo(p), `object-position:${pos}`)}</div>
    <div class="veil" style="background:linear-gradient(90deg, rgba(8,7,6,.97) 0%, rgba(8,7,6,.90) 40%, rgba(8,7,6,.32) 72%, rgba(8,7,6,.5) 100%)"></div>
    ${hTop(tag)}
    <div style="position:absolute;left:96px;right:96px;top:50%;transform:translateY(-46%);z-index:6;max-width:1160px">
      <div class="a" data-st="0.0"><span class="chip">${kicker}</span></div>
      <div class="a" data-st="0.04" style="margin-top:32px"><div class="h">${title}</div></div>
      <div class="a" data-st="0.12"><div class="s">${sub}</div></div>
    </div>
    ${hFoot()}
  </div>`);

const hStep = ({ p, pos = "50% 30%", tag, idx, name, target, steps, skip, chipLabel = "" }) => htmlDoc(1920, 1080, hCss, `
  <div class="scene">
    <div class="split">
      <div class="ph">${imgTag(photo(p), `object-position:${pos}`)}</div>
      <div class="tx">
        <div class="a" data-st="0.0"><span class="chip">0${idx} / 3${chipLabel}</span></div>
        <div class="a" data-st="0.02" style="margin-top:24px"><div class="h" style="font-size:100px">${name}</div></div>
        <div class="a" data-st="0.04" style="margin-top:10px;font-size:32px;letter-spacing:.1em;color:#ffd27a;font-weight:800">${target}</div>
        <div class="steps">
          ${steps.map((s, i) => `<div class="stp a" data-st="${0.07 + i * 0.07}"><span class="sn">${i + 1}</span><span>${s}</span></div>`).join("")}
        </div>
        <div class="a" data-st="0.3"><div class="skip">✕ ${skip}</div></div>
      </div>
    </div>
    ${hTop(tag)}
    ${hFoot()}
  </div>`);

const hShowcase = ({ tag, kicker, title, frames, bullets }) => htmlDoc(1920, 1080, hCss, `
  <div class="scene" style="background:radial-gradient(900px 620px at 88% 0%, rgba(255,90,31,.18), transparent 70%), #0b0a09">
    <div class="grid"></div>
    ${hTop(tag)}
    <div style="position:absolute;left:96px;top:150px;width:820px;z-index:6">
      <div class="a" data-st="0.0"><div class="k">${kicker}</div></div>
      <div class="a" data-st="0.03"><div class="h" style="font-size:86px">${title}</div></div>
      <div class="bul">${bullets.map((b, i) => `<div class="a" data-st="${0.1 + i * 0.07}"><b>0${i + 1}</b><span>${b}</span></div>`).join("")}</div>
    </div>
    ${frames.map((f, i) => `<div class="frame a" data-st="${0.08 + i * 0.08}" style="${f.style}">${imgTag(shot(f.src))}</div>`).join("")}
    ${hFoot()}
  </div>`);

const hEnd = ({ tag, title, sub, url }) => htmlDoc(1920, 1080, hCss, `
  <div class="scene" style="background:radial-gradient(1000px 680px at 85% 10%, rgba(255,90,31,.22), transparent 70%), #0b0a09">
    <div class="grid"></div>
    ${hTop(tag)}
    <div style="position:absolute;left:96px;top:50%;transform:translateY(-50%);z-index:6;max-width:1500px">
      <div class="a" data-st="0.0"><div class="k">先读懂身体，再动。</div></div>
      <div class="a" data-st="0.03"><div class="h">${title}</div></div>
      <div class="a" data-st="0.1"><div class="s">${sub}</div></div>
      <div class="a" data-st="0.16" style="margin-top:34px;display:flex;gap:14px"><span class="chip">${url}</span><span class="chip" style="background:#1b1815;color:#f3efe6;border:2px solid #3b352e">免费 · 不用注册 · 手机可开</span></div>
    </div>
    ${hFoot("not medical advice")}
  </div>`);

/* ------------------------------------------------------------------ */
/* 视频脚本（每个平台一套口播 + 画面）                                   */
/* ------------------------------------------------------------------ */
const ZH = { voice: "zh-CN-XiaoxiaoNeural", rate: "+8%" };
const EN = { voice: "en-US-AriaNeural", rate: "+4%" };

const VIDEOS = {};

/* 抖音：中文竖版，约 40s */
{
  const tts = ZH;
  VIDEOS.douyin = {
    out: "promo/multiplatform/douyin/video.mp4",
    w: 1080, h: 1920,
    scenes: [
      { tts, voice: "第一次进健身房，站在器械区五分钟不敢动，最后假装系鞋带，罚站了十分钟。", html: vHook({
        p: 13106809, pos: "50% 28%", tag: "健身小白记录 · 01",
        kicker: "第一次去健身房", title: "我在器械区<br><em>罚站了十分钟</em>", sub: "3 台最常碰到的器械：<b>怎么调 · 练哪 · 先别做啥</b>，我都记下来了。", sticker: "😭", stickerPos: "right:78px;top:200px",
      }) },
      { tts, voice: "后来回家做了功课，把新手最常碰到的三台器械搞明白了：高位下拉器、腿举机、腿弯举机。", html: vList({
        p: 39193394, pos: "50% 45%", tag: "先查后练 · 01 器械",
        kicker: "新手最常碰到的 3 台", title: "先把这 3 台<br>搞明白。",
        rows: [{ name: "高位下拉器", target: "背阔肌 + 肱二头肌" }, { name: "腿举机", target: "股四头肌 + 臀大肌" }, { name: "腿弯举机", target: "股二头肌 + 半腱肌 + 半膜肌" }],
      }) },
      { tts, voice: "第一台，高位下拉器，练背阔肌和肱二头肌。腿垫压稳大腿，握距略宽于肩，先沉肩再下拉，别拉到脖子后面。", html: vStep({
        p: 13965343, pos: "50% 30%", tag: "先查后练 · 01 器械", idx: 1, chipLabel: " · 器械", name: "高位下拉器", target: "背阔肌 + 肱二头肌",
        steps: ["腿垫压稳大腿，握距略宽于肩", "先沉肩，再下拉", "身体后仰别超过 15°"], skip: "别拉到脖子后面：肩关节外旋容易伤",
      }) },
      { tts, voice: "第二台，腿举机，练股四头肌和臀大肌。靠背调到手能轻松够到，双脚与肩同宽踩在踏板中部，膝盖别锁死，下放别让腰离开靠背。", html: vStep({
        p: 37785328, pos: "50% 28%", tag: "先查后练 · 02 器械", idx: 2, chipLabel: " · 器械", name: "腿举机", target: "股四头肌 + 臀大肌",
        steps: ["靠背调到手能轻松够到", "双脚与肩同宽，踩踏板中部", "膝盖别锁死；下放别太深"], skip: "膝盖锁死 + 骨盆后倾：腰容易离开靠背",
      }) },
      { tts, voice: "第三台，腿弯举机，练大腿后侧。膝盖对准转轴，踝垫压在小腿跟上方，下放控制两秒以上，腰别塌。", html: vStep({
        p: 14983277, pos: "50% 25%", tag: "先查后练 · 03 器械", idx: 3, chipLabel: " · 器械", name: "腿弯举机", target: "大腿后侧（股二头肌 · 半腱肌 · 半膜肌）",
        steps: ["膝盖对准转轴", "踝垫压在小腿跟上方，别压跟腱", "下放慢一点，控制 2 秒以上"], skip: "下放太快，腘绳肌容易拉伤",
      }) },
      { tts, voice: "完整图文和「新手第一周器械清单」我放主页简介啦。你第一次去健身房最怕哪台器械？评论区告诉我。", html: vCta({
        p: 28455330, pos: "50% 35%", tag: "先查后练 · 自取", kicker: "完整图文 + 清单", title: "主页简介<br><em>自取～</em>", sub: "第一次去健身房，你最怕哪台器械？<br>评论区告诉我👇",
        pills: ["免费", "不用注册", "手机可开", "40 台器械 · 120 个动作"], sticker: "🤍", stickerPos: "right:84px;top:200px",
      }) },
    ],
  };
}

/* TikTok：英文竖版，约 30s */
{
  const tts = EN;
  VIDEOS.tiktok = {
    out: "promo/multiplatform/tiktok/video.mp4",
    w: 1080, h: 1920,
    scenes: [
      { tts, voice: "POV: it's your first day at the gym, and every machine looks like a spaceship.", html: vHook({
        p: 34433960, pos: "50% 42%", tag: "GYM 101 · 01", kicker: "POV: YOUR FIRST GYM DAY", title: "Every machine<br>looks like a<br><em>spaceship</em> 🛸", sub: "Learn these <b>3</b> first — setup, target muscles & the one thing to skip.", sticker: "", foot: "not medical advice",
      }) },
      { tts, voice: "Don't panic. Learn these three first.", html: vList({
        p: 39193394, pos: "50% 45%", tag: "GYM 101 · 02", kicker: "LEARN THESE FIRST", title: "3 machines to<br>start with.",
        rows: [{ name: "Lat pulldown", target: "back · lats + biceps" }, { name: "Leg press", target: "quads + glutes" }, { name: "Leg curl", target: "hamstrings" }], foot: "not medical advice",
      }) },
      { tts, voice: "Lat pulldown. Thighs under the pad, shoulders down, and pull to your chest. Never behind your neck.", html: vStep({
        p: 13965343, pos: "50% 30%", tag: "GYM 101 · 03", idx: 1, name: "LAT PULLDOWN", target: "BACK · LATS + BICEPS",
        steps: ["Thighs locked under the pad", "Shoulders DOWN — pull to your chest", "Slight lean back, no swinging"], skip: "pulling behind your neck", foot: "not medical advice",
      }) },
      { tts, voice: "Leg press. Back on the pad, feet shoulder-width on the platform, and never lock your knees.", html: vStep({
        p: 37785328, pos: "50% 28%", tag: "GYM 101 · 04", idx: 2, name: "LEG PRESS", target: "QUADS + GLUTES",
        steps: ["Back pressed against the pad", "Feet shoulder-width, mid-platform", "Knees soft — never lock them out"], skip: "going so deep your hips lift", foot: "not medical advice",
      }) },
      { tts, voice: "Leg curl. Knees on the pivot, pad just above your heels, and lower slowly — two seconds down.", html: vStep({
        p: 14983277, pos: "50% 25%", tag: "GYM 101 · 05", idx: 3, name: "LEG CURL", target: "HAMSTRINGS",
        steps: ["Knees aligned with the pivot", "Pad just above your heels", "2 seconds down — no dropping"], skip: "arching your lower back", foot: "not medical advice",
      }) },
      { tts, voice: "The full guide and a 3D muscle map are free in my bio. Save this for your first gym day.", html: vCta({
        p: 28455330, pos: "50% 35%", tag: "GYM 101 · 06", kicker: "THE FULL GUIDE IS FREE", title: "Full guide +<br><em>3D muscle map</em>", sub: "60 muscles in 3D · 40 machines · 120 exercises<br><b>Free, no signup — link in bio.</b>",
        pills: ["Free", "No signup", "Save this"], sticker: "🤍", stickerPos: "right:84px;top:200px", foot: "not medical advice",
      }) },
    ],
  };
}

/* Instagram Reel：英文竖版，约 26s（更偏“save/分享”语气） */
{
  const tts = EN;
  VIDEOS.instagram = {
    out: "promo/multiplatform/instagram/reel.mp4",
    w: 1080, h: 1920,
    scenes: [
      { tts, voice: "First gym day? Don't wander around guessing. Start with these three machines.", html: vHook({
        p: 13106809, pos: "50% 26%", tag: "GYM 101 · SAVE THIS", kicker: "FIRST GYM DAY?", title: "Start with<br>these <em>3</em> machines.", sub: "Setup · target muscles · the one thing to skip.", foot: "not medical advice · link in bio",
      }) },
      { tts, voice: "Lat pulldown: shoulders down, pull to your chest — not behind your neck.", html: vStep({
        p: 13965343, pos: "50% 30%", tag: "GYM 101 · 01", idx: 1, name: "LAT PULLDOWN", target: "BACK · LATS + BICEPS",
        steps: ["Thighs locked under the pad", "Shoulders DOWN, pull to your chest", "Grip a little wider than shoulders"], skip: "pulling behind your neck", foot: "not medical advice · link in bio",
      }) },
      { tts, voice: "Leg press: back on the pad, feet shoulder-width, knees never locked.", html: vStep({
        p: 34433960, pos: "50% 40%", tag: "GYM 101 · 02", idx: 2, name: "LEG PRESS", target: "QUADS + GLUTES",
        steps: ["Back pressed against the pad", "Feet shoulder-width, mid-platform", "Knees soft — never lock them out"], skip: "going so deep your hips lift", foot: "not medical advice · link in bio",
      }) },
      { tts, voice: "Leg curl: knees on the pivot, and two seconds down.", html: vStep({
        p: 14983277, pos: "50% 25%", tag: "GYM 101 · 03", idx: 3, name: "LEG CURL", target: "HAMSTRINGS",
        steps: ["Knees aligned with the pivot", "Pad just above your heels", "2 seconds down — no dropping"], skip: "arching your lower back", foot: "not medical advice · link in bio",
      }) },
      { tts, voice: "The full guide is free — 60 muscles in 3D, 40 machines, 120 exercises. Link in bio. Save this for your first gym day.", html: vShowcase({
        tag: "GYM 101 · FULL GUIDE", kicker: "THE FULL GUIDE IS FREE", title: "60 muscles in 3D.<br>40 machines. <em>0 signups.</em>",
        frames: [
          { src: "public/press/screenshots/06-muscles-1440.png", style: "left:60px;top:520px;width:640px;transform:rotate(-2deg)" },
          { src: "public/about/journal.png", style: "right:56px;top:860px;width:560px;transform:rotate(2.2deg)" },
        ],
        bullets: ["Rotate the 3D muscle atlas", "Setup steps + safety notes for 40 machines", "Free · no account · save & share 🤍"],
        foot: "not medical advice · link in bio",
      }) },
    ],
  };
}

/* YouTube Shorts：英文竖版，约 40s */
{
  const tts = EN;
  VIDEOS["youtube-short"] = {
    out: "promo/multiplatform/youtube/short.mp4",
    w: 1080, h: 1920,
    scenes: [
      { tts, voice: "First time at the gym? Before you touch a single machine, learn these three.", html: vHook({
        p: 13106809, pos: "50% 26%", tag: "BEGINNER GUIDE", kicker: "FIRST TIME AT THE GYM?", title: "Learn these <span class='y'>3</span><br>machines<br>before you<br>touch anything.", sub: "Lat pulldown · Leg press · Leg curl<br><b>Setup, target muscles & what to skip.</b>", foot: "free guide in description",
      }) },
      { tts, voice: "Lat pulldown. Back and biceps. Thighs under the pad, shoulders down, pull to your chest — never behind your neck.", html: vStep({
        p: 13965343, pos: "50% 30%", tag: "BEGINNER GUIDE · 01", idx: 1, name: "LAT PULLDOWN", target: "LATS + BICEPS",
        steps: ["Thighs under the pad, grip a bit wider than shoulders", "Shoulders DOWN — pull to your chest", "Slight lean back, don't swing"], skip: "pulling behind your neck", foot: "free guide in description",
      }) },
      { tts, voice: "Leg press. Quads and glutes. Keep your back against the pad, feet shoulder-width, and never lock your knees.", html: vStep({
        p: 37785328, pos: "50% 28%", tag: "BEGINNER GUIDE · 02", idx: 2, name: "LEG PRESS", target: "QUADS + GLUTES",
        steps: ["Back against the pad", "Feet shoulder-width, mid-platform", "Never lock your knees"], skip: "going so deep your hips lift", foot: "free guide in description",
      }) },
      { tts, voice: "Leg curl. Hamstrings. Knees aligned with the pivot, pad above your heels, two seconds down — no swinging.", html: vStep({
        p: 14983277, pos: "50% 25%", tag: "BEGINNER GUIDE · 03", idx: 3, name: "LEG CURL", target: "HAMSTRINGS",
        steps: ["Knees aligned with the pivot", "Pad just above your heels", "2 seconds down — no swinging"], skip: "arching your lower back", foot: "free guide in description",
      }) },
      { tts, voice: "And before you train a muscle, know where it actually is. I built a free 3D muscle atlas with 60 muscles, plus 40 machine guides and 120 exercises — link in the description.", html: vShowcase({
        tag: "THE FREE TOOL", kicker: "THEN LOOK IT UP", title: "Know where the<br>muscle actually is.",
        frames: [
          { src: "public/press/screenshots/06-muscles-1440.png", style: "left:60px;top:500px;width:660px;transform:rotate(-2deg)" },
          { src: "public/about/progress.png", style: "right:54px;top:860px;width:560px;transform:rotate(2.2deg)" },
        ],
        bullets: ["60 muscles in 3D — rotate, tap, learn", "40 machines · 120 exercises", "Free · no signup · link in description"],
        foot: "free guide in description",
      }) },
      { tts, voice: "Learn the machine. Check the muscle. Then move.", html: vCta({
        p: 40006615, pos: "50% 45%", tag: "EXERCISE · 健身知识库", kicker: "START WITH THE GUIDE", title: "Learn the machine.<br>Check the muscle.<br><em>Then move.</em>", sub: "Free fitness knowledge base —<br><b>link in the description.</b>",
        pills: ["Free", "No signup", "60 muscles 3D", "40 machines", "120 exercises"], sticker: "💪", stickerPos: "right:84px;top:190px", foot: "not medical advice",
      }) },
    ],
  };
}

/* YouTube 长版：英文横版 16:9，约 60s */
{
  const tts = EN;
  VIDEOS["youtube-long"] = {
    out: "promo/multiplatform/youtube/long.mp4",
    w: 1920, h: 1080,
    scenes: [
      { tts, voice: "First time at the gym? Walking up to a machine and not knowing what it does is the worst feeling. Here are three machines to learn first — what they train, how to set them up, and what not to do.", html: hHook({
        p: 13106809, pos: "50% 26%", tag: "BEGINNER GUIDE", kicker: "FIRST TIME AT THE GYM?",
        title: "Learn these <span class='y'>3</span> machines<br><em>first.</em>",
        sub: "What they train, how to set them up,<br>and the one thing <b>not</b> to do.",
      }) },
      { tts, voice: "Number one: the lat pulldown. It trains your back — the lats — plus your biceps. Set your thighs under the pad, grip slightly wider than your shoulders, keep your wrists neutral. Then pull with your shoulders down. And never pull the bar behind your neck.", html: hStep({
        p: 13965343, pos: "50% 30%", tag: "STEP 01 · LAT PULLDOWN", idx: 1, name: "LAT PULLDOWN", target: "BACK · LATS + BICEPS",
        steps: ["Thighs under the pad, grip a bit wider than shoulders", "Neutral wrists; shoulders DOWN before you pull", "Pull to your chest, slight lean back"], skip: "pulling the bar behind your neck",
      }) },
      { tts, voice: "Number two: the leg press. Quads and glutes. Keep your back against the pad, feet shoulder-width in the middle of the platform. Don't lock your knees, and don't go so deep that your hips lift off the pad.", html: hStep({
        p: 37785328, pos: "50% 28%", tag: "STEP 02 · LEG PRESS", idx: 2, name: "LEG PRESS", target: "QUADS + GLUTES",
        steps: ["Back pressed against the pad", "Feet shoulder-width, mid-platform", "Knees soft — never lock them out"], skip: "going so deep your hips lift",
      }) },
      { tts, voice: "Number three: the leg curl. Hamstrings. Line your knees up with the pivot, put the pad just above your heels, and lower slowly — about two seconds down.", html: hStep({
        p: 14983277, pos: "50% 25%", tag: "STEP 03 · LEG CURL", idx: 3, name: "LEG CURL", target: "HAMSTRINGS",
        steps: ["Knees aligned with the pivot", "Pad just above your heels", "2 seconds down — no dropping"], skip: "arching your lower back",
      }) },
      { tts, voice: "And when you're not sure where a muscle is or what it does, look it up first. I built a free fitness knowledge base with 60 muscles you can rotate in 3D, 40 machines with setup steps and safety notes, 120 exercises, and a no-signup journal. Link in the description.", html: hShowcase({
        tag: "THE FREE TOOL", kicker: "LOOK IT UP FIRST", title: "Know the muscle.<br>Then train it.",
        bullets: ["60 muscles in a rotatable 3D atlas", "40 machines — setup, safety, alternatives", "120 exercises · no-signup training journal", "Free · no account needed"],
        frames: [
          { src: "public/press/screenshots/06-muscles-1440.png", style: "right:92px;top:120px;width:760px;transform:rotate(1.6deg)" },
          { src: "public/about/journal.png", style: "right:260px;top:560px;width:620px;transform:rotate(-2deg)" },
        ],
      }) },
      { tts, voice: "Learn the machine, check the muscle, then move. Free at exercise-journal dot com.", html: hEnd({
        tag: "EXERCISE · 健身知识库", title: "Learn the machine.<br>Check the muscle. <em>Then move.</em>",
        sub: "60 muscles in 3D · 40 machines · 120 exercises · training journal<br>Free. No signup. Not medical advice.",
        url: "www.exercise-journal.com",
      }) },
    ],
  };
}

/* B站：中文横版 16:9，约 55s */
{
  const tts = ZH;
  VIDEOS.bilibili = {
    out: "promo/multiplatform/bilibili/video.mp4",
    w: 1920, h: 1080,
    scenes: [
      { tts, voice: "第一次进健身房，器械区一排机器，是不是不知道该上哪台？先别急着练，把最常用的三台搞明白。", html: hHook({
        p: 13106809, pos: "50% 26%", tag: "健身新手 · 保姆级", kicker: "第一次进健身房",
        title: "先搞懂这 <span class='y'>3</span> 台器械，<br>再上<em>器械</em>。",
        sub: "怎么调 · 练哪 · 先别做什么 —— 每台都有调节步骤和安全注意。",
      }) },
      { tts, voice: "第一台，高位下拉器。练背阔肌和肱二头肌。腿垫压稳大腿，握距略宽于肩，先沉肩再下拉，别拉到脖子后面。", html: hStep({
        p: 13965343, pos: "50% 30%", tag: "01 · 高位下拉器", idx: 1, chipLabel: " · 器械", name: "高位下拉器", target: "背阔肌 + 肱二头肌",
        steps: ["腿垫压稳大腿，握距略宽于肩", "先沉肩，再下拉；手腕保持中立", "身体后仰别超过 15°"], skip: "别拉到脖子后面：肩关节外旋容易伤",
      }) },
      { tts, voice: "第二台，腿举机。练股四头肌和臀大肌。靠背调到手能轻松够到，双脚与肩同宽踩在踏板中部；膝盖别锁死，下放别让腰离开靠背。", html: hStep({
        p: 37785328, pos: "50% 28%", tag: "02 · 腿举机", idx: 2, chipLabel: " · 器械", name: "腿举机", target: "股四头肌 + 臀大肌",
        steps: ["靠背调到手能轻松够到", "双脚与肩同宽，踩踏板中部", "膝盖别锁死；下放别太深"], skip: "膝盖锁死 + 骨盆后倾：腰容易离开靠背",
      }) },
      { tts, voice: "第三台，腿弯举机。练大腿后侧。膝盖对准转轴，踝垫压在小腿跟上方，下放控制两秒以上，腰别塌。", html: hStep({
        p: 14983277, pos: "50% 25%", tag: "03 · 腿弯举机", idx: 3, chipLabel: " · 器械", name: "腿弯举机", target: "大腿后侧（股二头肌 · 半腱肌 · 半膜肌）",
        steps: ["膝盖对准转轴", "踝垫压在小腿跟上方，别压跟腱", "下放慢一点，控制 2 秒以上"], skip: "下放太快，腘绳肌容易拉伤",
      }) },
      { tts, voice: "器械记不住、动作要点混？我整理了一个免费的健身知识库，叫 EXERCISE。60 块肌肉能转着看 3D 位置，点开有起止点和关联动作；40 台器械都有调节步骤和安全注意；还有 120 个动作、200 条食物和免注册的训练日志。", html: hShowcase({
        tag: "FREE TOOL · EXERCISE", kicker: "先查后练", title: "一个免费的<br>健身知识库。",
        bullets: ["60 块肌肉：可旋转 3D 图谱，点开看起止点与关联动作", "40 台器械：调节步骤 · 安全注意 · 可替代器械", "120 个动作 + 200 条食物 + 20 组餐食", "免注册训练日志：本机存 · 可导出"],
        frames: [
          { src: "public/press/screenshots/06-muscles-1440.png", style: "right:90px;top:120px;width:760px;transform:rotate(1.6deg)" },
          { src: "public/about/progress.png", style: "right:280px;top:560px;width:620px;transform:rotate(-2deg)" },
        ],
      }) },
      { tts, voice: "链接放在简介和评论区。先读懂身体，再动。", html: hEnd({
        tag: "EXERCISE · 健身知识库", title: "先读懂身体，<em>再动。</em>",
        sub: "60 块肌肉 3D 图谱 · 40 台器械 · 120 个动作 · 免注册训练日志<br>免费 · 手机可开 · 非医疗建议",
        url: "www.exercise-journal.com",
      }) },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* render                                                             */
/* ------------------------------------------------------------------ */
const args = process.argv.slice(2);
const only = args.length ? new Set(args) : null;
const browser = await chromium.launch({ channel: CHANNEL, headless: true });
const page = await browser.newPage({ deviceScaleFactor: 1 });
try {
  for (const [id, v] of Object.entries(VIDEOS)) {
    if (only && !only.has(id)) continue;
    const t0 = Date.now();
    console.log(`\n=== ${id} (${v.w}×${v.h}) ===`);
    // 1) TTS + 场景时长
    const scenes = [];
    let total = 0;
    for (let i = 0; i < v.scenes.length; i++) {
      const s = v.scenes[i];
      let dur = s.dur ?? 3;
      if (s.voice) {
        const t = makeTts(`${id}-${i}`, s.voice, s.tts.voice, s.tts.rate);
        dur = Math.max(2.0, t.dur + 0.55);
      }
      scenes.push({ ...s, dur, audio: s.voice ? `${AUDIO}/${id}-${i}.mp3` : null });
      total += dur;
      console.log(`  scene ${i + 1}: ${dur.toFixed(2)}s`);
    }
    // 2) 合成音轨（每段 apad 到场景时长后拼接）
    const inputs = [];
    const filt = [];
    scenes.forEach((s, i) => {
      if (s.audio) inputs.push("-i", s.audio);
      else inputs.push("-f", "lavfi", "-t", s.dur.toFixed(3), "-i", "anullsrc=r=24000:cl=mono");
      filt.push(`[${i}:a]aresample=24000,apad=whole_dur=${s.dur.toFixed(3)},atrim=0:${s.dur.toFixed(3)}[a${i}]`);
    });
    filt.push(`${scenes.map((_, i) => `[a${i}]`).join("")}concat=n=${scenes.length}:v=0:a=1[out]`);
    const wav = `${AUDIO}/${id}.wav`;
    run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...inputs, "-filter_complex", filt.join(";"), "-map", "[out]", "-c:a", "pcm_s16le", wav]);
    // 3) 逐帧渲染
    const fdir = `${FRAMES}/${id}`;
    rmSync(fdir, { recursive: true, force: true });
    mkdirSync(fdir, { recursive: true });
    let fi = 0;
    for (let si = 0; si < scenes.length; si++) {
      const s = scenes[si];
      const n = Math.max(1, Math.round(s.dur * FPS));
      await page.setViewportSize({ width: v.w, height: v.h });
      await page.setContent(s.html, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(90);
      for (let k = 0; k < n; k++) {
        const p = n === 1 ? 0 : k / (n - 1);
        await page.evaluate((pp) => window.__t(pp), p);
        await page.screenshot({ path: `${fdir}/f${String(fi).padStart(5, "0")}.jpg`, type: "jpeg", quality: 90, clip: { x: 0, y: 0, width: v.w, height: v.h } });
        fi++;
      }
      console.log(`  scene ${si + 1} frames: ${n}`);
    }
    // 4) 编码
    mkdirSync(path.dirname(v.out), { recursive: true });
    run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-framerate", String(FPS), "-i", `${fdir}/f%05d.jpg`, "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "25", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-shortest", v.out]);
    rmSync(fdir, { recursive: true, force: true });
    const mb = (statSync(v.out).size / 1048576).toFixed(2);
    console.log(`  ✓ ${v.out}  ${mb} MB  ${total.toFixed(1)}s  (${((Date.now() - t0) / 1000).toFixed(0)}s elapsed)`);
  }
} finally {
  await browser.close();
}
