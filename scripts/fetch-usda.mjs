/**
 * 从 USDA FoodData Central 拉取权威营养数据（每 100 g）。
 *
 * 为什么要有这个脚本：
 *   食物数据不允许"我记得大概是"——所有数字必须能指回一个官方条目。
 *   USDA FoodData Central 是美国农业部官方数据库；Foundation / SR Legacy 是实验室实测数据，
 *   Branded 是厂商自报，本脚本默认只用前两类。Branded 仅用于乳清蛋白粉这类加工品，且会标注 dataType。
 *
 * 用法：
 *   node scripts/fetch-usda.mjs            # 查询并打印表格（含自检警告）
 *   node scripts/fetch-usda.mjs --write    # 同时写入 docs/usda-report.json 供人工核对
 *
 * 重要：DEMO_KEY 有速率限制。脚本对 429 做指数退避重试。
 * 自动匹配永远可能匹到"熟制/冷冻/其他产地"的同名条目 —— 所以每个目标都带
 * must / mustNot 正则与 expect 数值区间，跑完必须人工过一眼表格再落库。
 */

import { writeFileSync } from "node:fs";

const API = "https://api.nal.usda.gov/fdc/v1/foods/search";
const KEY = process.env.USDA_API_KEY ?? "DEMO_KEY";

const NUTRIENT = {
  1008: "kcal", // Energy (kcal)
  2047: "kcalAtwater", // Energy (Atwater General) —— Foundation 食物的口径
  2048: "kcalAtwaterAlt",
  1003: "proteinG",
  1005: "carbG",
  1004: "fatG",
  1079: "fiberG",
};

/** 各类加工/异种形态一律排除，避免匹配到"冷冻""熟制""其他产地"的条目 */
const MUST_NOT =
  /frozen|pasteurized|dried|dehydrated|canned|puffs|cereal|infant|baby food|new zealand|imitation|restaurant|fast food|microwave|powdered|concentrate|babyfood/i;

/**
 * expect 是"这一条大概该长什么样"的常识区间（每 100 g）。
 * 超出区间不是报错，是提示"这条需要人工核对"——自动匹配的兜底。
 */
const TARGETS = [
  { id: "f-chicken-breast", query: "chicken breast boneless skinless raw", must: /chicken, breast/i, prefer: "Foundation", expect: { kcal: [90, 130], proteinG: [20, 25] } },
  { id: "f-whole-egg", query: "egg whole raw fresh", must: /^egg, whole, raw/i, prefer: "Foundation", expect: { kcal: [130, 160], proteinG: [11, 14] } },
  { id: "f-beef-tenderloin", query: "beef loin tenderloin steak separable lean only raw", must: /tenderloin/i, prefer: "SR Legacy", expect: { kcal: [110, 160], proteinG: [19, 23] } },
  { id: "f-salmon", query: "fish salmon atlantic farmed raw", must: /salmon, atlantic/i, prefer: "Foundation", expect: { kcal: [170, 220], proteinG: [18, 22], fatG: [10, 15] } },
  { id: "f-greek-yogurt", query: "yogurt greek plain nonfat", must: /yogurt, greek/i, prefer: "Foundation", expect: { kcal: [50, 75], proteinG: [8, 12] } },
  { id: "f-whole-milk", query: "milk whole 3.25% milkfat", must: /^milk, whole, 3\.25/i, prefer: "Foundation", expect: { kcal: [55, 70], proteinG: [3, 4] } },
  { id: "f-cooked-rice", query: "rice white long-grain regular cooked enriched", must: /rice, white, long-grain, regular, (enriched|un enriched), cooked/i, prefer: "SR Legacy", expect: { kcal: [110, 145], carbG: [26, 30] } },
  { id: "f-oats", query: "oats whole grain rolled old fashioned", must: /oats/i, prefer: "SR Legacy", expect: { kcal: [350, 400], proteinG: [12, 15], fiberG: [8, 12] } },
  { id: "f-sweet-potato", query: "sweet potato raw unprepared", must: /sweet potato, raw/i, prefer: "SR Legacy", expect: { kcal: [80, 95], carbG: [18, 22] } },
  { id: "f-banana", query: "bananas raw", must: /^banana/i, prefer: "SR Legacy", expect: { kcal: [85, 95], carbG: [21, 24] } },
  { id: "f-broccoli", query: "broccoli raw", must: /^broccoli, raw/i, prefer: "SR Legacy", expect: { kcal: [30, 40], proteinG: [2.5, 3.5], fiberG: [2, 3] } },
  { id: "f-avocado", query: "avocados raw all commercial varieties", must: /^avocado/i, prefer: "SR Legacy", expect: { kcal: [150, 175], fatG: [13, 16], fiberG: [6, 7.5] } },
  { id: "f-olive-oil", query: "oil olive salad or cooking", must: /oil, olive/i, prefer: "SR Legacy", expect: { kcal: [870, 900], fatG: [98, 101] } },
  { id: "f-whey-protein", query: "whey protein isolate", must: /whey/i, prefer: "Branded", brand: true, expect: { proteinG: [70, 90] } },
];

const round1 = (v) => (v === null || v === undefined ? null : Math.round(v * 10) / 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, attempt = 0) {
  const res = await fetch(url);
  if (res.status === 429 && attempt < 6) {
    const wait = 20000 * (attempt + 1);
    console.log(`   … 429 限流，等 ${wait / 1000}s 后重试（第 ${attempt + 1} 次）`);
    await sleep(wait);
    return fetchJson(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function search(target) {
  const types = target.brand ? "Branded,SR Legacy,Foundation" : "Foundation,SR Legacy";
  const url =
    `${API}?api_key=${KEY}&query=${encodeURIComponent(target.query)}` +
    `&dataType=${encodeURIComponent(types)}&pageSize=25&requireAllWords=true`;
  const json = await fetchJson(url);
  const all = (json.foods ?? []).filter((f) => target.must.test(f.description));
  const clean = all.filter((f) => !MUST_NOT.test(f.description));
  const pool = clean.length > 0 ? clean : all;
  const rank = (f) => {
    if (target.prefer && f.dataType === target.prefer) return 0;
    if (f.dataType === "Foundation") return 1;
    if (f.dataType === "SR Legacy") return 2;
    return 3;
  };
  return [...pool].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

function macrosOf(food) {
  const out = { kcal: null, kcalAtwater: null, kcalAtwaterAlt: null, proteinG: null, carbG: null, fatG: null, fiberG: null };
  for (const n of food.foodNutrients ?? []) {
    const key = NUTRIENT[n.nutrientId];
    if (!key) continue;
    if (out[key] === null) out[key] = n.value ?? null;
  }
  const kcal = out.kcal ?? out.kcalAtwater ?? out.kcalAtwaterAlt ?? null;
  return {
    kcal: kcal === null ? null : Math.round(kcal),
    proteinG: round1(out.proteinG),
    carbG: round1(out.carbG),
    fatG: round1(out.fatG),
    fiberG: round1(out.fiberG ?? 0),
  };
}

function selfCheck(target, m) {
  const warns = [];
  for (const [k, [lo, hi]] of Object.entries(target.expect ?? {})) {
    const v = m[k];
    if (v === null || v === undefined) warns.push(`${k} 缺失`);
    else if (v < lo || v > hi) warns.push(`${k}=${v} 超出预期 ${lo}–${hi}`);
  }
  return warns;
}

const results = [];
for (const target of TARGETS) {
  process.stdout.write(`… ${target.id}\n`);
  try {
    const food = await search(target);
    if (!food) {
      results.push({ id: target.id, query: target.query, error: "no match" });
      continue;
    }
    const macros = macrosOf(food);
    const warns = selfCheck(target, macros);
    results.push({
      id: target.id,
      query: target.query,
      fdcId: food.fdcId,
      description: food.description,
      dataType: food.dataType,
      ndbNumber: food.ndbNumber ?? null,
      publishedDate: food.publishedDate ?? null,
      url: `https://fdc.nal.usda.gov/food-details/${food.fdcId}/nutrients`,
      ...macros,
      warnings: warns,
    });
  } catch (e) {
    results.push({ id: target.id, query: target.query, error: String(e.message ?? e) });
  }
  await sleep(2500);
}

const pad = (v, n) => String(v ?? "—").padEnd(n);
console.log(
  "\n" + pad("id", 20) + pad("fdcId", 9) + pad("type", 11) + pad("kcal", 6) +
    pad("P", 6) + pad("C", 6) + pad("F", 6) + pad("fib", 6) + "description",
);
for (const r of results) {
  if (r.error) {
    console.log(pad(r.id, 20) + "ERROR  " + r.error);
    continue;
  }
  console.log(
    pad(r.id, 20) + pad(r.fdcId, 9) + pad(r.dataType, 11) + pad(r.kcal, 6) +
      pad(r.proteinG, 6) + pad(r.carbG, 6) + pad(r.fatG, 6) + pad(r.fiberG, 6) + r.description,
  );
}
const flagged = results.filter((r) => r.warnings?.length);
if (flagged.length) {
  console.log("\n⚠ 需要人工核对：");
  for (const r of flagged) console.log(`  ${r.id}: ${r.warnings.join("；")}`);
}

if (process.argv.includes("--write")) {
  writeFileSync("docs/usda-report.json", JSON.stringify(results, null, 2) + "\n", "utf8");
  console.log("\n→ docs/usda-report.json");
}
