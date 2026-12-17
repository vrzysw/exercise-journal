import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  PROMO_EXPERIMENTS,
  PROMO_PAIN_POINTS,
  PROMO_TRIAL_STEPS,
  VOLUME_LIMITS,
  VOLUME_VISUAL_MAX,
  calcVolume,
  type PromoExperiment,
} from "@/lib/promo";
import { ROUTES } from "@/lib/routes";

/**
 * 门面（M12-1 / M12-2 / M12-3 / M12-7 / M12-8）的「会不会悄悄过期」检测：
 * ① 容量演示的算法与边界；
 * ② 痛点/试用步骤都指向站内真实路由；
 * ③ 三个互动试验开关各自真的被页面消费（否则「能单独撤掉」是假的）；
 * ④ /about 引用的三张截图真的存在且是 1440×900；
 * ⑤ 首页首屏真的摆出了入口，而不是又退回只有标题。
 */

const HOME_SRC = readFileSync("src/app/page.tsx", "utf8");
const PROMO_SRC = readFileSync("src/app/promo/page.tsx", "utf8");
const ABOUT_SRC = readFileSync("src/app/about/page.tsx", "utf8");
const FOOTER_SRC = readFileSync("src/components/shell/SiteFooter.tsx", "utf8");

describe("容量演示：算法与滑杆边界", () => {
  it("默认 60 kg × 8 次 × 3 组 = 1,440", () => {
    expect(
      calcVolume(
        VOLUME_LIMITS.weight.default,
        VOLUME_LIMITS.reps.default,
        VOLUME_LIMITS.sets.default,
      ),
    ).toBe(1440);
  });

  it("四舍五入到整数（2.5 kg 步进会产生 .5）", () => {
    expect(calcVolume(62.5, 5, 3)).toBe(938); // 937.5 → 938
    expect(calcVolume(0, 8, 3)).toBe(0);
  });

  it("每个滑杆的默认值都落在自己的 min–max 里，且 step > 0", () => {
    for (const [key, limit] of Object.entries(VOLUME_LIMITS)) {
      expect(limit.min, `${key} 的 min 应小于 max`).toBeLessThan(limit.max);
      expect(limit.default, `${key} 默认值不在范围内`).toBeGreaterThanOrEqual(limit.min);
      expect(limit.default, `${key} 默认值不在范围内`).toBeLessThanOrEqual(limit.max);
      expect(limit.step, `${key} 步进必须为正`).toBeGreaterThan(0);
    }
  });

  it("视觉刻度上限 = 最大滑杆组合（200 × 20 × 8），不是建议量", () => {
    expect(VOLUME_VISUAL_MAX).toBe(
      calcVolume(
        VOLUME_LIMITS.weight.max,
        VOLUME_LIMITS.reps.max,
        VOLUME_LIMITS.sets.max,
      ),
    );
    expect(VOLUME_VISUAL_MAX).toBe(32000);
  });
});

describe("痛点与试用步骤：条数稳定、链接都指向站内真实路由", () => {
  it("痛点 4 条、编号 01–04 不重复", () => {
    expect(PROMO_PAIN_POINTS).toHaveLength(4);
    expect(PROMO_PAIN_POINTS.map((p) => p.no)).toEqual(["01", "02", "03", "04"]);
  });

  it("四条痛点的落点分别是器械 / 动作 / 记一笔 / 进度", () => {
    const hrefs = PROMO_PAIN_POINTS.map((p) => p.href);
    expect(hrefs).toEqual([
      ROUTES.equipment,
      ROUTES.exercises,
      ROUTES.journalNew,
      ROUTES.journalProgress,
    ]);
    for (const p of PROMO_PAIN_POINTS) expect(p.cta.length).toBeGreaterThan(0);
  });

  it("免注册试用三步：选动作 → 记一组 → 看进度", () => {
    expect(PROMO_TRIAL_STEPS).toHaveLength(3);
    expect(PROMO_TRIAL_STEPS.map((s) => s.no)).toEqual(["01", "02", "03"]);
    expect(PROMO_TRIAL_STEPS.map((s) => s.href)).toEqual([
      ROUTES.exercises,
      ROUTES.journalNew,
      ROUTES.journalProgress,
    ]);
  });
});

describe("互动试验开关（M12-8）：每个开关都必须真的被消费", () => {
  it("三个试验默认都为布尔值（回退时改 false 即可）", () => {
    for (const [key, value] of Object.entries(PROMO_EXPERIMENTS)) {
      expect(typeof value, `${key} 应为布尔开关`).toBe("boolean");
    }
  });

  const consumers: Array<[PromoExperiment, string]> = [
    ["scrollReveal", "src/app/promo/page.tsx"],
    ["flowTabs", "src/app/promo/page.tsx"],
    ["volumeDemo", "src/app/promo/page.tsx"],
  ];

  for (const [key, file] of consumers) {
    it(`${key} 在 ${file} 里被读取，关掉后能退回静态内容`, () => {
      const src = readFileSync(file, "utf8");
      expect(src).toContain(`PROMO_EXPERIMENTS.${key}`);
    });
  }

  it("scrollReveal 关闭时不渲染 PromoMotion（退化为纯静态内容）", () => {
    expect(PROMO_SRC).toContain("PROMO_EXPERIMENTS.scrollReveal ? PromoMotion : Fragment");
  });
});

describe("/about 引用的截图与门面入口", () => {
  const SHOTS = ["muscles", "journal", "progress"];

  for (const name of SHOTS) {
    it(`public/about/${name}.png 存在且是 1440×900 PNG`, () => {
      const file = path.join("public", "about", `${name}.png`);
      expect(existsSync(file), `缺少截图 ${file}——跑 node scripts/shoot-about.mjs`).toBe(true);
      const buf = readFileSync(file);
      expect(buf.subarray(0, 4).toString("hex")).toBe("89504e47");
      expect(buf.readUInt32BE(16)).toBe(1440);
      expect(buf.readUInt32BE(20)).toBe(900);
      expect(statSync(file).size).toBeGreaterThan(20_000);
    });

    it(`/about 页面确实引用了 /about/${name}.png`, () => {
      expect(ABOUT_SRC).toContain(`/about/${name}.png`);
    });
  }

  it("首页首屏有主 CTA（免注册记一笔）与次 CTA（先逛 3D 肌肉图谱），并链到 /about", () => {
    expect(HOME_SRC).toContain("href={ROUTES.journalNew}");
    expect(HOME_SRC).toContain("href={ROUTES.musclesAtlas}");
    expect(HOME_SRC).toContain("href={ROUTES.about}");
    expect(HOME_SRC).toContain("免注册记第一笔");
  });

  it("首页有免注册试一试区块：设备存储说明 + 示例记录说明 + 三步", () => {
    expect(HOME_SRC).toContain("PROMO_TRIAL_STEPS");
    expect(HOME_SRC).toContain("先存在这台设备上");
    expect(HOME_SRC).toContain("示例记录");
    expect(HOME_SRC).not.toContain("本机模式");
    expect(HOME_SRC).not.toContain("JSON / CSV");
    expect(HOME_SRC).toContain("href={ROUTES.promo}");
  });

  it("页脚有「关于」与「宣传介绍」入口，/promo 与 /about 不是孤岛", () => {
    expect(FOOTER_SRC).toContain("href={ROUTES.about}");
    expect(FOOTER_SRC).toContain("href={ROUTES.promo}");
  });
});
