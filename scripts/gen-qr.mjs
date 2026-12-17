/**
 * 站外二维码（M16-5，2026-12-17 域名生效后补）：给海报 / 朋友圈 / 小红书评论区图用的静态二维码。
 *
 * 小红书图文内的二维码由 scripts/shoot-xhs.mjs 直接内嵌（带 UTM 归因，见 docs/41 §4.2）；
 * 这里产出的是「通用入口」二维码，放在 public/press/ 下，供 docs/39 素材包与 docs/43 使用。
 *
 * 用法：node scripts/gen-qr.mjs
 * 输出：public/press/qr-site.png（首页）· public/press/qr-promo.png（/promo 介绍页）
 */
import QRCode from "qrcode";
import { mkdirSync, statSync } from "node:fs";
import path from "node:path";

const SITE = "https://www.exercise-journal.com";
const OUT = "public/press";
const SIZE = 1000;

mkdirSync(OUT, { recursive: true });

const targets = [
  { file: "qr-site.png", url: `${SITE}/` },
  { file: "qr-promo.png", url: `${SITE}/promo` },
];

const rows = [];
for (const { file, url } of targets) {
  const out = path.join(OUT, file);
  await QRCode.toFile(out, url, {
    errorCorrectionLevel: "M",
    margin: 3,
    width: SIZE,
    color: { dark: "#000000", light: "#ffffff" },
  });
  const kb = Math.round(statSync(out).size / 1024);
  if (kb < 5) throw new Error(`${file} 只有 ${kb} KB，像是没生成出来`);
  rows.push(`  ${file}  ${kb} KB  ← ${url}`);
}
console.log(`共 ${targets.length} 张二维码：\n${rows.join("\n")}`);
