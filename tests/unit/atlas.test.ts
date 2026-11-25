import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  EQUIPMENT_FORM_LABELS,
  MUSCLE_GROUPS,
  REGION_LABELS as DOMAIN_REGION_LABELS,
  type MuscleGroupId,
  type Region,
} from "@/domain";
import {
  ATLAS_PARTS,
  GROUP_LABELS,
  REGION_GROUPS,
  REGION_LABELS,
  isPartActive,
} from "@/components/atlas/muscle-map.data";

/**
 * M1-5 自绘 SVG 的单测。
 *
 * 只测**纯数据**，不渲染 .tsx——vitest 这边把 tsconfig 的 `jsx: "preserve"`
 * 当成了 esbuild 的设置，import 一个 .tsx 组件会直接解析失败（见 docs/07）。
 * 所以几何数据抽进了 muscle-map.data.ts，画得对不对交给 Playwright：
 * 见 tests/e2e/atlas.spec.ts。
 */

const GROUPS = MUSCLE_GROUPS.map((g) => g.id);
const REGIONS = Object.keys(DOMAIN_REGION_LABELS) as Region[];

const ATLAS_FILES = [
  "src/components/atlas/MuscleMap.tsx",
  "src/components/atlas/EquipmentGlyph.tsx",
  "src/components/atlas/FoodGlyph.tsx",
];

/** 去掉注释再断言——组件注释里会提到「不用 <img>」，那是解释不是代码 */
const code = (file: string) =>
  readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

describe("肌群示意图：八肌群四体区都得画得出来", () => {
  it("八个肌群每个都有至少一个部件", () => {
    const covered = new Set(ATLAS_PARTS.map((p) => p.group));
    for (const group of GROUPS as MuscleGroupId[]) {
      expect(covered.has(group), `肌群 ${group}（${GROUP_LABELS[group]}）没有任何部件`).toBe(true);
    }
  });

  it("四个体区映射到的肌群都存在，且映射后确实点亮得起来", () => {
    for (const region of REGIONS) {
      const groups = REGION_GROUPS[region];
      expect(groups.length, `体区 ${region} 没映射任何肌群`).toBeGreaterThan(0);
      for (const g of groups) expect(GROUPS).toContain(g);
      const lit = ATLAS_PARTS.filter((p) => isPartActive(p, undefined, region));
      expect(lit.length, `体区 ${region} 一个部件都点不亮`).toBeGreaterThan(0);
    }
  });

  it("isPartActive：给了肌群就只认肌群（压过体区），什么都没给就全灭", () => {
    const chest = ATLAS_PARTS.find((p) => p.group === "chest")!;
    expect(isPartActive(chest, "chest", "lower-limb")).toBe(true);
    expect(isPartActive(chest, "thigh", "trunk")).toBe(false);
    expect(isPartActive(chest)).toBe(false);

    // 躯干 = 胸/腹/背，不该把大腿点亮
    const thigh = ATLAS_PARTS.find((p) => p.group === "thigh")!;
    expect(isPartActive(thigh, undefined, "trunk")).toBe(false);
    expect(isPartActive(thigh, undefined, "lower-limb")).toBe(true);
  });

  it("部件 id 不重复，且都在画布内（viewBox 240x212，画出去等于白画）", () => {
    const ids = ATLAS_PARTS.map((p) => p.id);
    expect(new Set(ids).size, `部件 id 有重复：${ids.join(",")}`).toBe(ids.length);

    for (const part of ATLAS_PARTS) {
      const box =
        part.shape.kind === "rect"
          ? { x1: part.shape.x, x2: part.shape.x + part.shape.w, y1: part.shape.y, y2: part.shape.y + part.shape.h }
          : {
              x1: part.shape.cx - part.shape.r,
              x2: part.shape.cx + part.shape.r,
              y1: part.shape.cy - part.shape.r,
              y2: part.shape.cy + part.shape.r,
            };
      expect(box.x1, `${part.id} 左边出界`).toBeGreaterThanOrEqual(0);
      expect(box.y1, `${part.id} 上边出界`).toBeGreaterThanOrEqual(0);
      expect(box.x2, `${part.id} 右边出界`).toBeLessThanOrEqual(240);
      expect(box.y2, `${part.id} 下边出界`).toBeLessThanOrEqual(212);
    }
  });

  it("正面身体在左半、背面身体在右半，两具不重叠", () => {
    const front = ATLAS_PARTS.filter((p) => p.side === "front");
    const back = ATLAS_PARTS.filter((p) => p.side === "back");
    expect(front.length).toBeGreaterThan(0);
    expect(back.length).toBeGreaterThan(0);
    const rightEdge = (p: (typeof ATLAS_PARTS)[number]) =>
      p.shape.kind === "rect" ? p.shape.x + p.shape.w : p.shape.cx + p.shape.r;
    const leftEdge = (p: (typeof ATLAS_PARTS)[number]) =>
      p.shape.kind === "rect" ? p.shape.x : p.shape.cx - p.shape.r;
    expect(Math.max(...front.map(rightEdge))).toBeLessThan(Math.min(...back.map(leftEdge)));
  });

  it("中文标签齐全：八肌群 + 四体区都有中文名", () => {
    for (const group of GROUPS as MuscleGroupId[]) {
      expect(GROUP_LABELS[group]?.length ?? 0, `${group} 缺中文名`).toBeGreaterThan(0);
    }
    for (const region of REGIONS) {
      expect(REGION_LABELS[region], `${region} 缺中文名`).toBeTruthy();
    }
  });
});

describe("自绘 SVG：不自造素材、不在客户端跑", () => {
  it("三个图都是服务端组件：没有 use client", () => {
    for (const file of ATLAS_FILES) {
      expect(code(file), `${file} 变成了客户端组件（会白白多带一份 JS）`).not.toContain('"use client"');
    }
  });

  it("不引用外部素材：没有 <img>、没有 http(s) 链接、没有 data: 图片", () => {
    for (const file of ATLAS_FILES) {
      const src = code(file);
      expect(src, `${file} 里出现了 <img>`).not.toMatch(/<img\b/);
      expect(src, `${file} 里出现了外链`).not.toMatch(/https?:\/\//);
      expect(src, `${file} 里出现了 data: 图片`).not.toMatch(/data:image/);
    }
  });

  it("器械图标覆盖全部 EquipmentForm，食物图标覆盖全部 FoodCategory", () => {
    const glyph = code("src/components/atlas/EquipmentGlyph.tsx");
    for (const form of Object.keys(EQUIPMENT_FORM_LABELS)) {
      // 带连字符的 key 在对象字面量里要加引号：plate-loaded: / "plate-loaded":
      const key = new RegExp(`["']?\\b${form}["']?\\s*:`);
      expect(key.test(glyph), `器械形态 ${form} 没有画`).toBe(true);
    }
    const food = code("src/components/atlas/FoodGlyph.tsx");
    for (const category of ["protein", "carb", "fat", "vegetable", "fruit", "dairy", "supplement"]) {
      expect(food, `食物分类 ${category} 没有画`).toContain(`${category}:`);
    }
  });
});

describe("深色底对比度：图用的是设计 token，不许自己发明颜色", () => {
  // 直接读 globals.css：改配色时这条测试跟着动，不用手动同步一份
  const css = readFileSync("src/app/globals.css", "utf8");
  const token = (name: string): [number, number, number] => {
    const m = new RegExp(`--${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)`).exec(css);
    if (!m) throw new Error(`globals.css 里找不到 --${name}`);
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  };
  const luminance = ([r, g, b]: [number, number, number]) => {
    const ch = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  const contrast = (a: [number, number, number], b: [number, number, number]) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it("高亮色 accent 对页面底色 ≥ 3:1（验收线）", () => {
    expect(contrast(token("accent"), token("bg"))).toBeGreaterThanOrEqual(3);
  });

  it("静默轮廓 muted 对卡片底色 ≥ 4.5:1（正文线）", () => {
    expect(contrast(token("muted"), token("surface"))).toBeGreaterThanOrEqual(4.5);
  });
});
