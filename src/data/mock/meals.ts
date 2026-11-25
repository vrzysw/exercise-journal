import type { MealTemplate } from "@/domain";

/**
 * 餐食组合只存 foodId + grams，不复制营养素。
 * 想算总热量就走 selector 现算——复制字段是后端化之后第一个会被骂的设计。
 *
 * 第 5 步定的规矩继续有效：targetKcal 是**设计意图**，不是计算结果。
 * 但 M1-4 起它不再手填——由脚本按 USDA 真值加总后取整写入（.cache/m1-4-meals.mjs），
 * 所以刚写完时「实算 == 目标」。它的用途仍是漂移探测器：
 * 一旦哪天的营养数据被修正，卡片上的「实算比目标多/少 X kcal」会立刻暴露出来。
 * ——— 不要偷偷改它去凑数。
 *
 * M1-4：从 4 条通用模板扩到 **20 条**，按 4 档目标（减脂 / 维持 / 增肌 / 耐力）× 5 个餐位
 * （早餐 / 午餐 / 晚餐 / 练前 / 练后）组织。四档不是「科学分型」，是四种常见诉求下的份量示意：
 * 减脂靠体积和蛋白密度撑饱腹感，增肌靠液体热量和主食量，耐力靠碳水总量，维持是两者之间。
 */

export const MEAL_TEMPLATES: readonly MealTemplate[] = [
  {
    id: "mt-cut-breakfast",
    slug: "cut-breakfast",
    nameZh: "减脂日早餐",
    slots: ["breakfast"],
    items: [
      { foodId: "f-oats", grams: 40 },
      { foodId: "f-egg-white", grams: 150 },
      { foodId: "f-blueberries", grams: 100 },
    ],
    targetKcal: 287,
    note: "用蛋清换掉一半蛋黄、燕麦只留 40g：同样有饱腹感，但把配额留给午餐的主食。",
  },
  {
    id: "mt-cut-lunch",
    slug: "cut-lunch",
    nameZh: "减脂日午餐",
    slots: ["lunch"],
    items: [
      { foodId: "f-chicken-breast", grams: 150 },
      { foodId: "f-rice-brown", grams: 120 },
      { foodId: "f-broccoli", grams: 150 },
      { foodId: "f-olive-oil", grams: 5 },
    ],
    targetKcal: 402,
    note: "糙米只给 120g 熟重，靠西兰花的大体积把碗填满——减脂期的饱腹感基本靠蔬菜体积撑着。",
  },
  {
    id: "mt-cut-dinner",
    slug: "cut-dinner",
    nameZh: "减脂日晚餐",
    slots: ["dinner"],
    items: [
      { foodId: "f-cod", grams: 180 },
      { foodId: "f-sweet-potato", grams: 150 },
      { foodId: "f-spinach", grams: 100 },
      { foodId: "f-olive-oil", grams: 5 },
    ],
    targetKcal: 344,
    note: "白身鱼比红肉更好控制脂肪；红薯是这餐唯一的淀粉来源，留到晚上是因为它消化慢、不容易睡醒就饿。",
  },
  {
    id: "mt-cut-pre-workout",
    slug: "cut-pre-workout",
    nameZh: "减脂日练前加餐",
    slots: ["pre-workout"],
    items: [
      { foodId: "f-banana", grams: 100 },
      { foodId: "f-greek-yogurt", grams: 150 },
    ],
    targetKcal: 178,
    note: "减脂期不做「练前空腹」的赌注：半根香蕉给糖原，希腊酸奶把蛋白质补上。",
  },
  {
    id: "mt-cut-post-workout",
    slug: "cut-post-workout",
    nameZh: "减脂日练后餐",
    slots: ["post-workout"],
    items: [
      { foodId: "f-chicken-breast", grams: 150 },
      { foodId: "f-cooked-rice", grams: 150 },
      { foodId: "f-banana", grams: 80 },
    ],
    targetKcal: 425,
    note: "练后是全天最该吃碳水的一餐；减脂期的缺口放在早餐和晚餐，不放在这里。",
  },
  {
    id: "mt-maintain-breakfast",
    slug: "maintain-breakfast",
    nameZh: "维持日早餐",
    slots: ["breakfast"],
    items: [
      { foodId: "f-oats", grams: 60 },
      { foodId: "f-whole-egg", grams: 100 },
      { foodId: "f-whole-milk", grams: 200 },
      { foodId: "f-blueberries", grams: 80 },
    ],
    targetKcal: 538,
    note: "和阶段一那条「训练日早餐」同源：慢碳 + 全价蛋白，只是把份量补到维持水平。",
  },
  {
    id: "mt-maintain-lunch",
    slug: "maintain-lunch",
    nameZh: "维持日午餐",
    slots: ["lunch"],
    items: [
      { foodId: "f-cooked-rice", grams: 200 },
      { foodId: "f-beef-flank", grams: 120 },
      { foodId: "f-broccoli", grams: 150 },
      { foodId: "f-olive-oil", grams: 8 },
    ],
    targetKcal: 561,
    note: "红肉一餐、白肉一餐的轮换里，这餐是红肉：铁和 B12 主要靠它。",
  },
  {
    id: "mt-maintain-dinner",
    slug: "maintain-dinner",
    nameZh: "维持日晚餐",
    slots: ["dinner"],
    items: [
      { foodId: "f-salmon", grams: 150 },
      { foodId: "f-rice-brown", grams: 150 },
      { foodId: "f-asparagus", grams: 120 },
      { foodId: "f-avocado", grams: 40 },
    ],
    targetKcal: 585,
    note: "每周两三次深海鱼，鳄梨用来把脂肪拉到合理区间，而不是靠额外淋油。",
  },
  {
    id: "mt-maintain-pre-workout",
    slug: "maintain-pre-workout",
    nameZh: "维持日练前加餐",
    slots: ["pre-workout"],
    items: [
      { foodId: "f-bagel", grams: 80 },
      { foodId: "f-whey-protein", grams: 30 },
    ],
    targetKcal: 317,
    note: "练前 60–90 分钟：贝果快速供能，乳清在血里等着，训练后半段不至于掉力。",
  },
  {
    id: "mt-maintain-post-workout",
    slug: "maintain-post-workout",
    nameZh: "维持日练后餐",
    slots: ["post-workout"],
    items: [
      { foodId: "f-pasta", grams: 200 },
      { foodId: "f-chicken-breast", grams: 150 },
      { foodId: "f-tomato", grams: 100 },
    ],
    targetKcal: 493,
    note: "练后正餐走「低脂 + 足量碳水」：脂肪少一点，胃排空快一点。",
  },
  {
    id: "mt-bulk-breakfast",
    slug: "bulk-breakfast",
    nameZh: "增肌日早餐",
    slots: ["breakfast"],
    items: [
      { foodId: "f-oats", grams: 100 },
      { foodId: "f-whole-egg", grams: 150 },
      { foodId: "f-whole-milk", grams: 300 },
      { foodId: "f-peanut-butter", grams: 20 },
    ],
    targetKcal: 897,
    note: "增肌期最省事的加法是液体热量：全脂奶 300g + 花生酱 20g，比多煎两个蛋容易吃下去。",
  },
  {
    id: "mt-bulk-lunch",
    slug: "bulk-lunch",
    nameZh: "增肌日午餐",
    slots: ["lunch"],
    items: [
      { foodId: "f-cooked-rice", grams: 300 },
      { foodId: "f-beef-ground-85", grams: 150 },
      { foodId: "f-broccoli", grams: 150 },
      { foodId: "f-olive-oil", grams: 10 },
    ],
    targetKcal: 852,
    note: "主食给到 300g 熟重；85% 瘦的牛肉末比鸡胸更扛饿，也更容易吃够热量。",
  },
  {
    id: "mt-bulk-dinner",
    slug: "bulk-dinner",
    nameZh: "增肌日晚餐",
    slots: ["dinner"],
    items: [
      { foodId: "f-rice-brown", grams: 250 },
      { foodId: "f-chicken-thigh", grams: 180 },
      { foodId: "f-bell-pepper", grams: 100 },
      { foodId: "f-avocado", grams: 60 },
    ],
    targetKcal: 829,
    note: "带皮鸡腿肉是增肌期性价比最高的蛋白来源之一——同样的钱买到更多热量和脂肪。",
  },
  {
    id: "mt-bulk-pre-workout",
    slug: "bulk-pre-workout",
    nameZh: "增肌日练前加餐",
    slots: ["pre-workout"],
    items: [
      { foodId: "f-bread-whole-wheat", grams: 100 },
      { foodId: "f-peanut-butter", grams: 25 },
      { foodId: "f-banana", grams: 120 },
    ],
    targetKcal: 509,
    note: "练前 90 分钟吃，别贴着训练吃：全麦面包 + 花生酱的组合消化偏慢。",
  },
  {
    id: "mt-bulk-post-workout",
    slug: "bulk-post-workout",
    nameZh: "增肌日练后餐",
    slots: ["post-workout"],
    items: [
      { foodId: "f-cooked-rice", grams: 250 },
      { foodId: "f-salmon", grams: 180 },
      { foodId: "f-whey-protein", grams: 30 },
    ],
    targetKcal: 805,
    note: "练后 2 小时内把这餐吃完；乳清只是补足蛋白缺口，不是「必须喝」的仪式。",
  },
  {
    id: "mt-endurance-breakfast",
    slug: "endurance-breakfast",
    nameZh: "耐力日早餐",
    slots: ["breakfast"],
    items: [
      { foodId: "f-oats", grams: 80 },
      { foodId: "f-banana", grams: 120 },
      { foodId: "f-whole-milk", grams: 250 },
      { foodId: "f-honey", grams: 20 },
    ],
    targetKcal: 624,
    note: "长距离训练日的早餐以碳水为主：蜂蜜是快碳，和燕麦的慢碳叠在一起。",
  },
  {
    id: "mt-endurance-lunch",
    slug: "endurance-lunch",
    nameZh: "耐力日午餐",
    slots: ["lunch"],
    items: [
      { foodId: "f-pasta", grams: 300 },
      { foodId: "f-chicken-breast", grams: 150 },
      { foodId: "f-tomato", grams: 150 },
      { foodId: "f-olive-oil", grams: 10 },
    ],
    targetKcal: 748,
    note: "意面 300g 熟重是耐力日的常规量；番茄和少量油让这餐不至于太寡淡、太难吃下。",
  },
  {
    id: "mt-endurance-dinner",
    slug: "endurance-dinner",
    nameZh: "耐力日晚餐",
    slots: ["dinner"],
    items: [
      { foodId: "f-rice-brown", grams: 250 },
      { foodId: "f-chicken-thigh", grams: 150 },
      { foodId: "f-sweet-potato", grams: 150 },
      { foodId: "f-spinach", grams: 120 },
    ],
    targetKcal: 797,
    note: "两个淀粉来源叠在一起是有意的：耐力训练的糖原补充靠「总量」而不是「某一种主食」。",
  },
  {
    id: "mt-endurance-pre-workout",
    slug: "endurance-pre-workout",
    nameZh: "耐力日练前加餐",
    slots: ["pre-workout"],
    items: [
      { foodId: "f-bagel", grams: 100 },
      { foodId: "f-banana", grams: 120 },
      { foodId: "f-honey", grams: 15 },
    ],
    targetKcal: 417,
    note: "长课前的加餐几乎全是快碳：训练强度低、时间长，脂肪和蛋白这时候帮不上忙。",
  },
  {
    id: "mt-endurance-post-workout",
    slug: "endurance-post-workout",
    nameZh: "耐力日练后餐",
    slots: ["post-workout"],
    items: [
      { foodId: "f-cooked-rice", grams: 200 },
      { foodId: "f-chicken-breast", grams: 150 },
      { foodId: "f-apricots-dried", grams: 40 },
      { foodId: "f-whey-protein", grams: 30 },
    ],
    targetKcal: 621,
    note: "练后第一口先补糖原：米饭 + 杏干，蛋白跟着一起补，别只喝蛋白粉。",
  },
];
