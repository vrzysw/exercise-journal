import puppeteer from "puppeteer-core";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const start = ["/", "/muscles", "/muscles/pectoralis-major", "/muscles/deltoid", "/equipment", "/equipment/parallel-bars", "/exercises", "/exercises/dip", "/nutrition", "/nutrition/meals/high-protein-lunch", "/nutrition/meals/training-breakfast", "/journal", "/journal/workout", "/journal/workout/demo-workout-1", "/journal/new", "/journal/body", "/journal/diet", "/journal/progress", "/disclaimer"];

const b = await puppeteer.launch({ executablePath: EDGE, headless: true });
const page = await b.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(`[console] ${page.url()} :: ${m.text().slice(0,160)}`); });
page.on("pageerror", (e) => errors.push(`[pageerror] ${page.url()} :: ${String(e).slice(0,160)}`));

const links = new Set();
for (const r of start) {
  await page.goto(BASE + r, { waitUntil: "networkidle2" });
  const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
  for (const h of hrefs) if (h && h.startsWith("/")) links.add(h.split("?")[0]);
}

console.log("== 内部链接（去重）: " + links.size + " 条 ==");
const bad = [];
for (const l of [...links].sort()) {
  const res = await page.goto(BASE + l, { waitUntil: "domcontentloaded" }).catch(() => null);
  const code = res ? res.status() : 0;
  if (code >= 400) bad.push(`${code} ${l}`);
}
console.log(bad.length ? "✗ 死链：\n  " + bad.join("\n  ") : "✓ 无死链");
console.log("\n== 控制台错误: " + errors.length + " ==");
for (const e of errors.slice(0, 12)) console.log("  " + e);
await b.close();
