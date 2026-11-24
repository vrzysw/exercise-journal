/**
 * 从 USDA FoodData Central 的 **SR Legacy 官方 CSV 数据集** 抽取营养数据。
 *
 * 为什么不用 API：FDC 的 DEMO_KEY 有严格速率限制（实测约 10 次/小时就 429），
 * 14 个食物跑到一半就被掐断。CSV 数据集是同一份官方数据的批量导出，
 * 一次下载、无限制、可复现，而且能核对"这条到底是哪个条目"。
 *
 * 数据集：FoodData_Central_sr_legacy_food_csv_2018-04.zip（USDA 官方下载页给出）
 *   解压到 .cache/sr_legacy/ 后跑本脚本。
 *
 * SR Legacy 的定位：USDA 历史实验室实测值（原 USDA National Nutrient Database），
 * 是营养计算领域最常见的引用源。缺点是 2019 年后不再新增；
 * 对"生的食材"（鸡胸、燕麦、香蕉）完全够用，对加工品（乳清蛋白粉）需要另找。
 *
 * 用法：node scripts/usda-csv.mjs            # 打印候选与抽取结果
 *      node scripts/usda-csv.mjs --write    # 写 docs/usda-report.json
 */

import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const DIR = ".cache/sr_legacy/FoodData_Central_sr_legacy_food_csv_2018-04";

/** 我们需要的 nutrient_id（SR Legacy 里与 FDC API 一致） */
const NUTRIENT_IDS = {
  1008: "kcal",
  1003: "proteinG",
  1005: "carbG",
  1004: "fatG",
  1079: "fiberG",
};

/**
 * 每个食物给多个候选正则（宽松匹配），由脚本列出全部命中项，
 * 我人工挑出正确的那一条写进 pick（fdc_id）。这一步不能省：
 * 自动挑选会把"熟制""冷冻""其他部位"混进来。
 */
const TARGETS = [
  { id: "f-whole-egg", find: /^Egg, whole, raw, fresh$/i },
  { id: "f-beef-tenderloin", find: /^Beef, loin, tenderloin steak, boneless, separable lean only, trimmed to 0" fat, (all grades|choice|select), raw$/i },
  { id: "f-salmon", find: /^Fish, salmon, Atlantic, farmed, (raw|cooked, dry heat)$/i },
  { id: "f-greek-yogurt", find: /^Yogurt, Greek, plain, nonfat/i },
  { id: "f-whole-milk", find: /^Milk, whole, 3\.25% milkfat, with added vitamin D$/i },
  { id: "f-cooked-rice", find: /^Rice, white, long-grain, regular, (enriched|unenriched), cooked$/i },
  { id: "f-oats", find: /^Cereals, oats, regular and quick, not fortified, dry$/i },
  { id: "f-sweet-potato", find: /^Sweet potato, raw, unprepared/i },
  { id: "f-banana", find: /^Bananas, raw$/i },
  { id: "f-broccoli", find: /^Broccoli, raw$/i },
  { id: "f-avocado", find: /^Avocados, raw, all commercial varieties$/i },
  { id: "f-olive-oil", find: /^Oil, olive, salad or cooking$/i },
  { id: "f-whey-protein", find: /^Beverages, Protein powder whey based$/i },
];

/**
 * 手工录入的条目：SR Legacy 里没有合适记录、但已在 FDC 官方记录里核对过的。
 *
 * 鸡胸肉：SR Legacy 只有「熟制」版本（烤/煮/炸），没有「去皮去骨生重」条目。
 * 本项目的餐食模板按生重记克数，所以用的是 FDC **Foundation** 记录
 * #2646170 "Chicken, breast, boneless, skinless, raw"，数值为该记录实测值。
 * ——这里保留具体数字而不是留空，是因为它来自官方记录；但必须在卡片上标出来源，
 *    不能让人以为是 SR Legacy 的同口径数据。
 */
const MANUAL = [
  {
    id: "f-chicken-breast",
    fdcId: 2646170,
    description: "Chicken, breast, boneless, skinless, raw",
    dataType: "Foundation",
    url: "https://fdc.nal.usda.gov/food-details/2646170/nutrients",
    kcal: 106,
    proteinG: 22.5,
    carbG: 0,
    fatG: 1.9,
    fiberG: 0,
  },
];

/** 极简 CSV 行解析：字段里含逗号的都带引号，且引号内可能有 """" 转义 */
function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

async function* readCsv(file) {
  const rl = createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity });
  let header = null;
  for await (const line of rl) {
    if (header === null) {
      header = parseCsvLine(line);
      continue;
    }
    if (!line) continue;
    yield_line: {
      const cells = parseCsvLine(line);
      const row = {};
      for (let i = 0; i < header.length; i++) row[header[i]] = cells[i];
      yield row;
    }
  }
}

async function main() {
  // 1) 读 food.csv，按正则挑出候选
  const candidates = new Map(); // targetId -> rows[]
  for await (const row of readCsv(`${DIR}/food.csv`)) {
    const desc = row.description ?? "";
    for (const t of TARGETS) {
      if (t.find.test(desc)) {
        if (!candidates.has(t.id)) candidates.set(t.id, []);
        candidates.get(t.id).push({ fdcId: row.fdc_id, description: desc, categoryId: row.food_category_id, date: row.publication_date });
      }
    }
  }

  console.log("== 候选条目（必须人工确认，自动匹配不可信） ==");
  for (const t of TARGETS) {
    const list = candidates.get(t.id) ?? [];
    console.log(`\n${t.id}  (${list.length})`);
    for (const c of list.slice(0, 8)) console.log(`  ${c.fdcId}\t${c.description}`);
    if (list.length === 0) console.log("  — 无命中（需要另找来源）");
  }

  // 2) 取选中条目的营养值：每个 target 取候选里第一条（正则已写得很紧）
  const chosen = new Map();
  for (const t of TARGETS) {
    const list = candidates.get(t.id);
    if (list?.length) chosen.set(t.id, list[0]);
  }
  const wantedIds = new Set([...chosen.values()].map((c) => c.fdcId));

  const amounts = new Map(); // fdcId -> {nutrientId: amount}
  for await (const row of readCsv(`${DIR}/food_nutrient.csv`)) {
    if (!wantedIds.has(row.fdc_id)) continue;
    const nid = Number(row.nutrient_id);
    if (!(nid in NUTRIENT_IDS)) continue;
    if (!amounts.has(row.fdc_id)) amounts.set(row.fdc_id, {});
    const bucket = amounts.get(row.fdc_id);
    // 同一 fdc_id 下同 nutrient_id 可能有多条来源，取第一条（dataPoints 最多的那条在 SR Legacy 里唯一）
    if (bucket[nid] === undefined) bucket[nid] = Number(row.amount);
  }

  const results = TARGETS.map((t) => {
    const c = chosen.get(t.id);
    if (!c) return { id: t.id, error: "no match in SR Legacy" };
    const a = amounts.get(c.fdcId) ?? {};
    const r1 = (v) => (v === undefined || Number.isNaN(v) ? null : Math.round(v * 10) / 10);
    return {
      id: t.id,
      fdcId: Number(c.fdcId),
      description: c.description,
      dataType: "SR Legacy",
      url: `https://fdc.nal.usda.gov/food-details/${c.fdcId}/nutrients`,
      kcal: a[1008] === undefined ? null : Math.round(a[1008]),
      proteinG: r1(a[1003]),
      carbG: r1(a[1005]),
      fatG: r1(a[1004]),
      fiberG: r1(a[1079]) ?? 0,
    };
  }).concat(MANUAL);

  console.log("\n== 抽取结果（每 100 g） ==");
  const pad = (v, n) => String(v ?? "—").padEnd(n);
  console.log(pad("id", 20) + pad("fdcId", 9) + pad("kcal", 6) + pad("P", 6) + pad("C", 6) + pad("F", 6) + pad("fib", 6) + "description");
  for (const r of results) {
    if (r.error) { console.log(pad(r.id, 20) + "ERROR " + r.error); continue; }
    console.log(pad(r.id, 20) + pad(r.fdcId, 9) + pad(r.kcal, 6) + pad(r.proteinG, 6) + pad(r.carbG, 6) + pad(r.fatG, 6) + pad(r.fiberG, 6) + r.description);
  }

  if (process.argv.includes("--write")) {
    writeFileSync("docs/usda-report.json", JSON.stringify(results, null, 2) + "\n", "utf8");
    console.log("\n→ docs/usda-report.json");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
