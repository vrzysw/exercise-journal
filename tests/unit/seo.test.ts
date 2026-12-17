import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { OG_SIZE, SHARE_CARD_PATHS, shareMetadata, type ShareCard } from "@/lib/seo";
import { SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { ROUTES } from "@/lib/routes";
import {
  listEquipment,
  listExercises,
  listMealTemplates,
  listMuscles,
} from "@/data/repositories";

/**
 * 门面元信息（M12-4 / M13-3）的"会不会悄悄过期"检测：
 * ① 分享卡每张都得真的在 public/og 下，且是 1200×630 的 PNG；
 * ② 页面只要写了 openGraph，就必须带上自己的分享图（Next 浅合并，不带就盖掉 layout 的）；
 * ③ sitemap 只收真有页面的地址——尤其别把没有页面的食物详情收进去；
 * ④ robots 挡的是排障/登录/离线，不是公开知识库。
 */

describe("分享卡：路径、文件与尺寸", () => {
  const cards = Object.keys(SHARE_CARD_PATHS) as ShareCard[];

  for (const card of cards) {
    it(`${card} 分享卡存在于 public 下且是有效 PNG`, () => {
      const rel = SHARE_CARD_PATHS[card];
      expect(rel).toMatch(/^\/og\/[a-z]+\.png$/);
      const file = path.join("public", rel);
      expect(existsSync(file), `缺少分享卡文件 ${file}——跑 node scripts/gen-og.mjs`).toBe(true);
      const buf = readFileSync(file);
      // PNG 签名 89 50 4E 47
      expect(buf.subarray(0, 4).toString("hex")).toBe("89504e47");
      expect(statSync(file).size).toBeGreaterThan(10_000);
    });
  }

  it("分享卡宽高与 OG_SIZE 一致（读 PNG IHDR）", () => {
    for (const card of cards) {
      const buf = readFileSync(path.join("public", SHARE_CARD_PATHS[card]));
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      expect({ card, width, height }).toEqual({ card, width: OG_SIZE.width, height: OG_SIZE.height });
    }
  });
});

type OpenGraphShape = {
  images?: unknown;
  description?: string;
  type?: string;
  locale?: string;
  siteName?: string;
  url?: string;
};
type TwitterShape = { card?: string; images?: unknown };

const ogOf = (meta: ReturnType<typeof shareMetadata>) => meta.openGraph as OpenGraphShape;
const twOf = (meta: ReturnType<typeof shareMetadata>) => meta.twitter as TwitterShape;

describe("shareMetadata：openGraph / twitter 成对给出", () => {
  it("不传 card 时用首页默认图", () => {
    const meta = shareMetadata({ title: "标题" });
    expect(ogOf(meta).images).toEqual([
      { url: SHARE_CARD_PATHS.home, ...OG_SIZE, alt: "标题" },
    ]);
    expect(twOf(meta).card).toBe("summary_large_image");
    expect(twOf(meta).images).toEqual([SHARE_CARD_PATHS.home]);
  });

  it("传了 card 就换成对应栏目的图，描述缺省回落到站点描述", () => {
    const meta = shareMetadata({ title: "人体肌肉 · EXERCISE", card: "muscles" });
    expect(ogOf(meta).images).toEqual([
      { url: SHARE_CARD_PATHS.muscles, ...OG_SIZE, alt: "人体肌肉 · EXERCISE" },
    ]);
    expect(ogOf(meta).description).toBeTruthy();
    expect(ogOf(meta).type).toBe("website");
    expect(ogOf(meta).locale).toBe("zh_CN");
    expect(ogOf(meta).siteName).toBe(SITE_NAME);
  });

  it("站点标题里带站点名，分享时不会只剩一个英文词", () => {
    expect(SITE_TITLE).toContain(SITE_NAME);
    expect(SITE_TITLE).toContain("健身");
    expect(SITE_URL).not.toMatch(/\/$/);
  });

  it("对外地址默认是新域名 https://www.exercise-journal.com（2026-12-17 域名切换）", () => {
    if (process.env.NEXT_PUBLIC_SITE_URL) return; // 环境变量覆盖时由部署配置决定
    expect(SITE_URL).toBe("https://www.exercise-journal.com");
  });
});

describe("页面元信息：写了 openGraph 的页面必须带图", () => {
  const SECTION_PAGES: Array<[string, ShareCard]> = [
    ["src/app/about/page.tsx", "promo"],
    ["src/app/promo/page.tsx", "promo"],
    ["src/app/muscles/page.tsx", "muscles"],
    ["src/app/equipment/page.tsx", "equipment"],
    ["src/app/exercises/page.tsx", "exercises"],
    ["src/app/nutrition/page.tsx", "nutrition"],
    ["src/app/journal/page.tsx", "journal"],
  ];

  for (const [file, card] of SECTION_PAGES) {
    it(`${file} 用 shareMetadata 且指向 ${card} 卡`, () => {
      const src = readFileSync(file, "utf8");
      expect(src).toContain("shareMetadata");
      expect(src).toContain(`card: "${card}"`);
    });
  }

  it("layout 的默认 openGraph 带首页分享卡", () => {
    const src = readFileSync("src/app/layout.tsx", "utf8");
    expect(src).toContain("shareMetadata");
    expect(src).toContain("metadataBase");
  });
});

describe("sitemap：只收真有页面的地址", () => {
  it("首页 + 11 个栏目页 + 肌肉/器械/动作/餐食详情", async () => {
    const [muscles, equipment, exercises, meals] = await Promise.all([
      listMuscles(),
      listEquipment(),
      listExercises(),
      listMealTemplates(),
    ]);
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls).toHaveLength(12 + muscles.length + equipment.length + exercises.length + meals.length);
    expect(new Set(urls).size, "sitemap 有重复地址").toBe(urls.length);
    expect(urls.every((u) => u === SITE_URL || u.startsWith(`${SITE_URL}/`))).toBe(true);
    expect(urls).toContain(SITE_URL);
    expect(urls).toContain(`${SITE_URL}${ROUTES.muscles}`);
    expect(urls).toContain(`${SITE_URL}${ROUTES.journal}`);
    expect(urls).toContain(`${SITE_URL}${ROUTES.about}`);
    expect(urls).toContain(`${SITE_URL}${ROUTES.promo}`);
  });

  it("不收没有页面的食物详情（ROUTES.food 仍在表里但没有页面）", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls.some((u) => u.includes("/nutrition/foods/"))).toBe(false);
  });

  it("不收私人数据页与排障/登录/离线页", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    const forbidden = ["/journal/workout", "/journal/diet", "/journal/body", "/journal/progress", "/journal/data", "/login", "/diagnostics", "/offline", "/auth/"];
    for (const p of forbidden) {
      expect(urls.some((u) => u === `${SITE_URL}${p}` || u.startsWith(`${SITE_URL}${p}/`)), `sitemap 不该收 ${p}`).toBe(false);
    }
  });

  it("每条都带 changeFrequency 与 priority，且没有 lastModified（知识库是静态的）", async () => {
    const entries = await sitemap();
    for (const e of entries) {
      expect(e.changeFrequency).toBeTruthy();
      expect(typeof e.priority).toBe("number");
      expect(e.lastModified).toBeUndefined();
    }
    const byPriority = new Map(entries.map((e) => [e.priority, e.url]));
    expect(byPriority.get(1.0)).toBe(SITE_URL);
  });
});

describe("robots：放行公开知识库，只挡排障/登录/离线", () => {
  const r = robots();
  const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;

  it("全站允许", () => {
    expect(rule?.allow).toBe("/");
  });

  it("挡的是 /diagnostics /login /auth/ /offline", () => {
    expect(rule?.disallow).toEqual(["/diagnostics", "/login", "/auth/", "/offline"]);
  });

  it("指向 sitemap.xml", () => {
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });
});
