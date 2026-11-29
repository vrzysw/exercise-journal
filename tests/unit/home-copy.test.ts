import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  listEquipment,
  listExercises,
  listFoods,
  listMealTemplates,
  listMuscles,
} from "@/data/repositories";
import { HOME_STATS } from "@/lib/home-stats";

/**
 * 首页文案的"会不会过期"检测。
 *
 * 由来：阶段一那版首页写着「这一版只立结构、不追功能」「17 规划路由 / 0 真实后端」，
 * 等内容填满、页面涨到 255 个之后它还在，三档截图复核时一眼看出来。
 * 所以这里做两件事：① 统计数字必须跟 repository 的真实条数相等；
 * ② 首页源码里不许再出现那几句已经过期的说法。
 */

const HOME_SRC = readFileSync("src/app/page.tsx", "utf8");
const DISCLAIMER_SRC = readFileSync("src/app/disclaimer/page.tsx", "utf8");

describe("首页：统计数字与真实数据对账", () => {
  it("四个模块", () => {
    expect(HOME_STATS[0][0]).toBe("4");
  });

  it("「知识条目」= 肌肉 + 器械 + 动作 + 食物 + 餐食 的真实条数之和", async () => {
    const [muscles, equipment, exercises, foods, meals] = await Promise.all([
      listMuscles(),
      listEquipment(),
      listExercises(),
      listFoods(),
      listMealTemplates(),
    ]);
    const total = muscles.length + equipment.length + exercises.length + foods.length + meals.length;
    expect(
      Number(HOME_STATS[1][0]),
      `首页写的是 ${HOME_STATS[1][0]}，实际是 ${total}（肌肉 ${muscles.length} / 器械 ${equipment.length} / 动作 ${exercises.length} / 食物 ${foods.length} / 餐食 ${meals.length}）`,
    ).toBe(total);
  });

  it("「知识条目」的标签必须交代口径：它把动作与餐食也算进去了", () => {
    const label = HOME_STATS[1][1];
    expect(label, `标签是「${label}」，没写清 440 里含动作与餐食`).toContain("动作");
    expect(label, `标签是「${label}」，没写清 440 里含动作与餐食`).toContain("餐食");
  });

  it("「3 层」写的是分层结构，别偷偷改成别的东西", () => {
    expect(HOME_STATS[2][0]).toBe("3 层");
    expect(HOME_STATS[2][1]).toBe("分层结构");
  });

  it("「0 后端」必须仍然成立：数据全在本机，没有线上依赖", () => {
    expect(HOME_STATS[3][0]).toBe("0");
    expect(HOME_STATS[3][1]).toContain("本机");
  });
});

describe("免责声明：范围与版本里的数字同样要对账", () => {
  it("「肌肉 60 / 器械 40 / 动作 120 / 食物 200 / 餐食 20」必须是真实条数", async () => {
    const [muscles, equipment, exercises, foods, meals] = await Promise.all([
      listMuscles(),
      listEquipment(),
      listExercises(),
      listFoods(),
      listMealTemplates(),
    ]);
    const shape = `肌肉 ${muscles.length} / 器械 ${equipment.length} / 动作 ${exercises.length} / 食物 ${foods.length} / 餐食 ${meals.length}`;
    expect(
      DISCLAIMER_SRC.includes(shape),
      `src/app/disclaimer/page.tsx 的「范围与版本」里没写「${shape}」——数字涨了但声明没跟着改`,
    ).toBe(true);
  });

  it("三种出处写全：USDA / 教材 / 编辑内容（别再把三种说成两种）", () => {
    expect(DISCLAIMER_SRC).toContain("三种出处");
    expect(DISCLAIMER_SRC).not.toContain("两种出处");
    expect(DISCLAIMER_SRC).toContain("USDA FoodData Central");
    expect(DISCLAIMER_SRC).toContain("编辑内容");
  });
});

describe("首页：过期文案不许回来", () => {
  const STALE = [
    "只立结构", // 阶段一的口径
    "不追功能", // 同上
    "规划路由", // ROUTE_COUNT 时代
    "真实后端", // 现在根本没有后端
    "内容在后续步骤逐块填入", // 内容已经填完第一轮了
    "本阶段做什么", // 阶段一的三栏标题
    "本阶段不做什么",
  ];

  for (const phrase of STALE) {
    it(`首页里不该再出现「${phrase}」`, () => {
      expect(HOME_SRC.includes(phrase), `src/app/page.tsx 里还有过期说法「${phrase}」`).toBe(false);
    });
  }

  it("首页要给出真实能做的范围（现在能做什么 / 还不能做什么）", () => {
    expect(HOME_SRC).toContain("现在能做什么");
    expect(HOME_SRC).toContain("现在还不能做什么");
  });

  it("能改记录这件事，首页与免责声明都得同步（别再把编辑算进「还没有」）", () => {
    expect(HOME_SRC, "首页「现在能做什么」没提改记录与撤销").toContain("撤销");
    expect(
      HOME_SRC.includes("编辑已有记录（只能新增/删除）"),
      "首页还把编辑算进「还不能做」，但 M2-1 已经能改了",
    ).toBe(false);
    expect(
      DISCLAIMER_SRC.includes("还没有：账号与云同步、编辑已有记录"),
      "免责声明还把编辑算进「还没有」",
    ).toBe(false);
    expect(DISCLAIMER_SRC, "免责声明没写删除后的撤销窗口").toContain("10 秒撤销");
  });

  it("饮食能记了，首页与免责声明不许再说「饮食单条的增删」还没做", () => {
    expect(
      HOME_SRC.includes("饮食单条的增删"),
      "首页还把饮食录入算进「还不能做」，但 M2-2 已经能记了",
    ).toBe(false);
    expect(HOME_SRC, "首页没写饮食可以逐条删").toContain("饮食逐条可删");
    expect(DISCLAIMER_SRC, "免责声明没写饮食也可删与撤销").toContain("饮食逐条可删");
  });

  it("体重趋势图能看了，首页不许再把它算进「还不能做什么」", () => {
    expect(
      HOME_SRC.includes("体重趋势图。这些排在"),
      "首页还把体重趋势图算进「还不能做」，但 M2-3 已经画出来了",
    ).toBe(false);
    expect(HOME_SRC, "首页「现在能做什么」没提趋势图").toContain("7 / 30 / 90 天");
  });

  it("训练计划能写了，首页不许再把它算进「还不能做什么」", () => {
    expect(
      HOME_SRC.includes("把训练排成周期性计划"),
      "首页还把训练计划算进「还不能做」，但 M2-4 已经能写了",
    ).toBe(false);
    expect(HOME_SRC, "首页「现在能做什么」没提训练计划").toContain("从这份开始练");
  });

  it("数据能导出导回了，首页与免责声明不许再说「还没有导出备份」", () => {
    expect(
      HOME_SRC.includes("导出备份"),
      "首页还把「导出备份」算进「还不能做」，但 M2-5 已经能导出了",
    ).toBe(false);
    expect(HOME_SRC, "首页「现在能做什么」没提导出").toContain("导出成 JSON");

    const disclaimer = readFileSync("src/app/disclaimer/page.tsx", "utf8");
    expect(disclaimer, "免责声明还说没有导出备份").not.toContain("还没有：账号与云同步、导出备份");
    expect(disclaimer, "免责声明没写导出/导入已支持").toContain("能再导回来");
  });

  it("「现在能做什么」是逐条清单，不是一大段（M2 收尾）", () => {
    const block = /title: "现在能做什么",[\s\S]*?items: \[([\s\S]*?)\][\s\S]*?title: "现在还不能做什么"/.exec(
      HOME_SRC,
    );
    expect(block, "首页找不到「现在能做什么」的 items 清单").toBeTruthy();
    const bullets = (block?.[1] ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.startsWith('"') && line.endsWith('",'));
    expect(bullets.length, "能力清单少于 6 条，说明又被写回一大段了").toBeGreaterThanOrEqual(6);
    for (const line of bullets) {
      expect(line.length, `这一条太长了（${line.length} 字），读不动：${line}`).toBeLessThan(80);
    }
  });

  it("今日状态与 .ics 能看了，首页不许再把它算进「还不能做什么」", () => {
    expect(
      HOME_SRC.includes("今日状态与 .ics 日程"),
      "首页还把今日状态/.ics 算进「还不能做」，但 M2-6 已经做了",
    ).toBe(false);
    expect(HOME_SRC, "首页「现在能做什么」没提日志卡状态").toContain("上次训练在几天前");
    expect(HOME_SRC, "首页「现在能做什么」没提 .ics 导出").toContain(".ics");

    const disclaimer = readFileSync("src/app/disclaimer/page.tsx", "utf8");
    expect(disclaimer, "免责声明没写单次训练可导出 .ics").toContain(".ics");
  });

  it("食物能按营养素反查了，首页不许再把它算进「还不能做什么」", () => {
    expect(
      HOME_SRC.includes("食物库里按营养素反查"),
      "首页还把营养素反查算进「还不能做」，但 docs/17 #17 已经做了",
    ).toBe(false);
    expect(HOME_SRC, "首页「现在能做什么」没提营养素反查").toContain("按营养素反查");
  });

  it("云端同步与 PWA 都能用了，首页不许再说没有（M3/M4 已落地）", () => {
    expect(HOME_SRC.includes("登录与云同步"), "首页还把云同步算进「还不能做」").toBe(false);
    expect(HOME_SRC.includes("装成 App"), "首页还把装成 App 算进「还不能做」").toBe(false);

    const disclaimer = readFileSync("src/app/disclaimer/page.tsx", "utf8");
    expect(disclaimer, "免责声明没提可选登录与云同步").toContain("邮箱魔法链接");
    expect(disclaimer, "免责声明没提断网排队").toContain("排队");
    expect(disclaimer, "免责声明没提 PWA 安装").toContain("PWA");
    expect(disclaimer.includes("还没有：账号与云同步、离线安装"), "免责声明仍在说没有云同步").toBe(false);
  });
});
