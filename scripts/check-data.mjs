#!/usr/bin/env node
/**
 * 数据完整性体检（不依赖 TS 运行时，用正则读 mock 源码）。
 *
 * 为什么值得单独写一个：训练内容里最隐蔽的 bug 是**悬空外键**——
 * 肌肉页显示"关联动作 3 个"，点开发现动作引用了一块不存在的肌肉，
 * 页面不会报错，只会静默少一条。这类问题靠肉眼永远查不完。
 *
 * 另有一条纪律检查：**营养数字只准来自 USDA FoodData Central**。
 * 这是用户在步骤 5 定下的硬约束（"数据必须来自官方认可来源，禁止臆造"）。
 * 之前它只写在注释里，而注释拦不住下一个人手填一条——所以在这里断言。
 *
 * 用法：node scripts/check-data.mjs
 * 退出码：0 = 干净；1 = 有悬空引用 / 重复 id / 出处违规
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const mockDir = join(root, "src", "data", "mock");

const read = (f) => readFileSync(join(mockDir, f), "utf8");

/** 抓取 `id: "xxx"` 形式的定义 */
const collectIds = (src) => {
  const ids = new Set();
  for (const m of src.matchAll(/\bid:\s*"([^"]+)"/g)) ids.add(m[1]);
  return ids;
};

/** 抓取 `slug: "xxx"` 形式 */
const collectSlugs = (src) => {
  const slugs = new Set();
  for (const m of src.matchAll(/\bslug:\s*"([^"]+)"/g)) slugs.add(m[1]);
  return slugs;
};

/**
 * 抓取 `fieldName: [...]`、`fieldName: "x"` 里的引用。
 * 覆盖 `[\n "a",\n "b"\n]` 这种跨行数组。
 */
const collectRefs = (src, field) => {
  const refs = [];
  const re = new RegExp(`${field}:\\s*(\\[[^\\]]*\\]|"[^"]*")`, "g");
  for (const m of src.matchAll(re)) {
    const body = m[1];
    for (const s of body.matchAll(/"([^"]+)"/g)) refs.push(s[1]);
  }
  return refs;
};

const muscleSrc = read("muscles.ts");
const equipmentSrc = read("equipment.ts");
const exerciseSrc = read("exercises.ts");
const mealSrc = read("meals.ts");
const foodSrc = read("foods.ts");

const muscleIds = collectIds(muscleSrc);
const equipmentIds = collectIds(equipmentSrc);
const exerciseIds = collectIds(exerciseSrc);
const foodIds = collectIds(foodSrc);
const mealIds = collectIds(mealSrc);

const problems = [];

const dupCheck = (name, src) => {
  const seen = new Map();
  for (const m of src.matchAll(/\bid:\s*"([^"]+)"/g)) {
    seen.set(m[1], (seen.get(m[1]) ?? 0) + 1);
  }
  for (const [id, n] of seen) if (n > 1) problems.push(`重复 id [${name}]: ${id} ×${n}`);

  const slugSeen = new Map();
  for (const m of src.matchAll(/\bslug:\s*"([^"]+)"/g)) {
    slugSeen.set(m[1], (slugSeen.get(m[1]) ?? 0) + 1);
  }
  for (const [slug, n] of slugSeen) if (n > 1) problems.push(`重复 slug [${name}]: ${slug} ×${n}`);
};

dupCheck("muscles", muscleSrc);
dupCheck("equipment", equipmentSrc);
dupCheck("exercises", exerciseSrc);
dupCheck("foods", foodSrc);
dupCheck("meals", mealSrc);

const check = (label, refs, pool, kind) => {
  for (const r of refs) {
    if (!pool.has(r)) problems.push(`悬空引用 ${label} → ${r}（${kind}不存在）`);
  }
};

// 动作拥有的关系
check("exercise.primaryMuscleIds", collectRefs(exerciseSrc, "primaryMuscleIds"), muscleIds, "肌肉");
check("exercise.secondaryMuscleIds", collectRefs(exerciseSrc, "secondaryMuscleIds"), muscleIds, "肌肉");
check("exercise.equipmentIds", collectRefs(exerciseSrc, "equipmentIds"), equipmentIds, "器械");

// 器械拥有的关系
check("equipment.targetMuscleIds", collectRefs(equipmentSrc, "targetMuscleIds"), muscleIds, "肌肉");
check("equipment.alternativeIds", collectRefs(equipmentSrc, "alternativeIds"), equipmentIds, "器械");

// 餐食拥有的关系
check("meal.items.foodId", collectRefs(mealSrc, "foodId"), foodIds, "食物");

// 反向检查：每块肌肉至少被一个动作引用（否则详情页"关联动作 0"可能是漏填）
const referencedMuscles = new Set([
  ...collectRefs(exerciseSrc, "primaryMuscleIds"),
  ...collectRefs(exerciseSrc, "secondaryMuscleIds"),
]);
const orphanMuscles = [...muscleIds].filter((id) => !referencedMuscles.has(id));
const orphanEquipment = [...equipmentIds].filter(
  (id) => !collectRefs(exerciseSrc, "equipmentIds").includes(id),
);

// 适用性标注（fitFor）与宏量营养素的一致性
// 规则写在 src/data/mock/foods.ts 头部；这里做机器复核，防止"标签和数字打架"。
const fitProblems = [];
const fitNotes = [];
const foodBlocks = foodSrc.split(/\n  \{\n/).slice(1);

for (const block of foodBlocks) {
  const id = (block.match(/id:\s*"([^"]+)"/) ?? [, "?"])[1];
  const num = (field) => {
    const m = block.match(new RegExp(`${field}:\\s*(-?[\\d.]+)`));
    return m ? Number(m[1]) : null;
  };
  const kcal = num("kcal");
  const protein = num("proteinG");
  const fiber = num("fiberG") ?? 0;
  const fitMatch = block.match(/fitFor:\s*\[([^\]]*)\]/);
  const hasFitField = Boolean(fitMatch);
  const fitFor = fitMatch ? [...fitMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]) : [];
  const hasNote = /fitForNote:/.test(block);

  if (!hasFitField) {
    fitProblems.push(`${id}: 缺少 fitFor 字段（哪怕是 [] 也要显式写出来）`);
    continue;
  }
  if (kcal === null || protein === null) {
    fitProblems.push(`${id}: 缺少 kcal / proteinG，无法复核适用性`);
    continue;
  }

  const density = (protein / kcal) * 100;
  const wantMuscle = density >= 9;
  const wantFatLoss = kcal <= 120 || (density >= 8 && kcal <= 200) || (fiber >= 3 && kcal <= 200);

  const hasMuscle = fitFor.includes("muscle-gain");
  const hasFatLoss = fitFor.includes("fat-loss");

  const mismatch = [];
  if (hasMuscle && !wantMuscle) {
    mismatch.push(`标了增肌，但蛋白密度仅 ${density.toFixed(1)}g/100kcal（需 ≥9）`);
  }
  if (!hasMuscle && wantMuscle && !hasNote) {
    mismatch.push(`蛋白密度 ${density.toFixed(1)}g/100kcal 达标却没标增肌`);
  }
  if (hasFatLoss && !wantFatLoss) {
    mismatch.push(
      `标了减脂，但 ${kcal}kcal/100g、纤维 ${fiber}g、蛋白密度 ${density.toFixed(1)}（三条通道都不满足）`,
    );
  }
  if (!hasFatLoss && wantFatLoss && !hasNote) {
    mismatch.push(`满足减脂通道（${kcal}kcal、纤维 ${fiber}g）却没标减脂`);
  }

  if (mismatch.length) {
    if (hasNote) fitNotes.push(`${id}: ${mismatch.join("；")} —— 已用 fitForNote 说明`);
    else for (const m of mismatch) fitProblems.push(`${id}: ${m}`);
  }
}

// —— 出处断言：每条食物的 data 都必须来自 usda(fdcId, 官方英文描述) ——
// 只认 usda() 这条通道：它同时保证 verified=true、label 里有 `USDA FDC #<id>`、url 可点开核对。
const provenanceProblems = [];
const fdcOwners = new Map();

for (const block of foodBlocks) {
  const id = (block.match(/id:\s*"([^"]+)"/) ?? [, "?"])[1];
  // 描述可能用单引号（含 `0" fat` 这类带双引号的官方写法），两种都接
  const call = block.match(/data:\s*usda\(\s*(\d+)\s*,\s*["']([^"']*)["']/);
  if (!call) {
    provenanceProblems.push(`${id}: data 不是 usda(fdcId, description) —— 营养值必须能追到 FDC 条目`);
    continue;
  }
  const [, fdcId, description] = call;
  if (!/^\d{4,8}$/.test(fdcId)) provenanceProblems.push(`${id}: fdcId "${fdcId}" 不像 FDC 编号`);
  if (description.trim().length < 4) {
    provenanceProblems.push(`${id}: usda() 缺官方条目英文描述（卡片上要显示，空描述等于没出处）`);
  }
  if (/verified:\s*false/.test(block)) provenanceProblems.push(`${id}: verified 被标成 false`);
  fdcOwners.set(fdcId, [...(fdcOwners.get(fdcId) ?? []), id]);
}

const fdcNotes = [];
for (const [fdcId, ids] of fdcOwners) {
  if (ids.length > 1) fdcNotes.push(`FDC #${fdcId} 被 ${ids.length} 条食物共用：${ids.join(", ")}`);
}

console.log("== 数据完整性体检 ==");
console.log(`肌肉 ${muscleIds.size} / 器械 ${equipmentIds.size} / 动作 ${exerciseIds.size} / 食物 ${foodIds.size} / 餐食 ${mealIds.size}`);

if (orphanMuscles.length) {
  console.log(`\n提示：${orphanMuscles.length} 块肌肉没有任何动作引用（详情页会显示"关联动作 0"）：`);
  console.log("  " + orphanMuscles.join(", "));
}
if (orphanEquipment.length) {
  console.log(`\n提示：${orphanEquipment.length} 台器械没有任何动作引用：`);
  console.log("  " + orphanEquipment.join(", "));
}

if (fitNotes.length) {
  console.log(`\n注：${fitNotes.length} 条适用性标注与每 100g 数字不一致，但写了 fitForNote 说明：`);
  for (const n of fitNotes) console.log("  - " + n);
}

if (fdcNotes.length) {
  console.log(`\n注：${fdcNotes.length} 个 FDC 条目被多条食物共用（同一来源撑多条要确认不是复制粘贴）：`);
  for (const n of fdcNotes) console.log("  - " + n);
}

if (fitProblems.length) {
  problems.push(...fitProblems.map((p) => `fitFor 矛盾：${p}`));
}

if (provenanceProblems.length) {
  problems.push(...provenanceProblems.map((p) => `出处违规：${p}`));
}

if (problems.length) {
  console.log(`\n✗ 发现 ${problems.length} 个问题：`);
  for (const p of problems) console.log("  - " + p);
  process.exitCode = 1;
} else {
  const traced = fdcOwners.size;
  console.log(
    `\n✓ 无悬空引用，无重复 id/slug；${traced}/${foodIds.size} 条食物可追溯到 USDA FDC 条目`,
  );
}
