import { expect, test } from "@playwright/test";

/**
 * M2-3 身体指标：趋势图、时间窗、编辑、删除撤销。
 *
 * 为什么这些只能 e2e：趋势图的坐标是 SVG 属性、时间窗是客户端 state、
 * 撤销窗口是 10 秒的计时器 —— 单测能验几何与数据层，验不了「页面上真的变了」。
 *
 * 输入框用 placeholder 定位：`Field` 的 label 把 hint 也包进去了，
 * `getByLabel(/体重/)` 会同时匹配到「体重 kg」那一栏和无关文本（实测 count=3）。
 */
test.describe("身体指标", () => {
  const weightInput = (page: import("@playwright/test").Page) => page.getByPlaceholder("77.9");

  /**
   * 种三条体重，日期按「今天往前推」算。
   *
   * 为什么不用仓库里那三条示例（`src/data/mock/journal-seed.ts`）：它们的日期是写死的
   * `2026-11-10 / 11-17 / 11-24`，30 天窗口一滑过去就会凭空少点——2026-12-01 这天
   * 「切到 7 天窗口」那条就是这么红的（窗口从 11-25 起算，11-24 正好被排在外面，count 变 0）。
   * 示例数据是给人看的，测试的锚点必须跟着「今天」走。
   *
   * 同时写 `exercise.journal.seeded=1`，让应用别再往里播种，条数才可断。
   */
  async function seedMetrics(page: import("@playwright/test").Page) {
    const daysAgo = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${d.getFullYear()}-${mm}-${dd}`;
    };
    const metric = (id: string, date: string, weightKg: number) => ({
      id,
      date,
      weightKg,
      bodyFatPct: null,
      waistCm: 84,
      note: null,
      createdAt: new Date(`${date}T07:20:00+08:00`).toISOString(),
      revision: 1,
    });
    const seeded = [
      metric("m-early", daysAgo(16), 78.4),
      metric("m-mid", daysAgo(9), 78.1),
      metric("m-late", daysAgo(2), 77.9),
    ];

    await page.addInitScript(
      ([key, seededKey, json]) => {
        window.localStorage.setItem(key as string, json as string);
        window.localStorage.setItem(seededKey as string, "1");
      },
      [
        "exercise.journal.v2",
        "exercise.journal.seeded",
        JSON.stringify({
          version: 2,
          workouts: {},
          dietEntries: {},
          bodyMetrics: Object.fromEntries(seeded.map((m) => [m.id, m])),
          routines: {},
        }),
      ],
    );
  }

  test("30 天窗口画出种子的 3 条，记一条后变 4 条", async ({ page }) => {
    await seedMetrics(page);
    await page.goto("/journal/body");

    const trend = page.locator("[data-trend-window='30']");
    await expect(trend).toHaveAttribute("data-trend-count", "3");
    // 首尾差是这个图唯一的数字结论：种子 78.4 → 77.9 就是 -0.5
    await expect(trend).toHaveAttribute("data-trend-delta", "-0.5");
    await expect(page.locator("svg[role='img']")).toHaveCount(1);
    // 折线至少有一段（点数 ≥ 2 才画路径）
    await expect(page.locator("svg[role='img'] path[stroke]").first()).toBeVisible();

    await weightInput(page).fill("78.5");
    await page.getByRole("button", { name: "记下来" }).click();

    await expect(trend).toHaveAttribute("data-trend-count", "4");
    await expect(page.locator("tbody tr")).toHaveCount(4);
    await expect(page.locator("tbody tr").first()).toContainText("78.5");
  });

  test("切到 7 天窗口只保留窗口内的点", async ({ page }) => {
    await seedMetrics(page);
    await page.goto("/journal/body");
    await expect(page.locator("[data-trend-window='30']")).toHaveAttribute("data-trend-count", "3");

    await page.getByRole("button", { name: "近 7 天" }).click();

    // 种子是今天往前 16 / 9 / 2 天；7 天窗口只装得下最近那条
    const trend = page.locator("[data-trend-window='7']");
    await expect(trend).toHaveAttribute("data-trend-count", "1");
    await expect(trend).toContainText("只有 1 条记录");
  });

  test("改一次：表里数值跟着变；删一条能撤回", async ({ page }) => {
    await seedMetrics(page);
    await page.goto("/journal/body");

    // 先记一条今天的数据，方便定位
    await weightInput(page).fill("79.2");
    await page.getByRole("button", { name: "记下来" }).click();

    const row = page.locator("tbody tr").filter({ hasText: "79.2" });
    await expect(row).toHaveCount(1);

    // 编辑：整条覆盖
    await row.getByRole("button", { name: "改" }).click();
    await expect(page.getByRole("button", { name: "保存修改" })).toBeVisible();
    await weightInput(page).fill("76.4");
    await page.getByRole("button", { name: "保存修改" }).click();

    await expect(page.locator("tbody tr").filter({ hasText: "76.4" })).toHaveCount(1);
    await expect(page.locator("tbody tr").filter({ hasText: "79.2" })).toHaveCount(0);

    // 删除 + 撤销
    const edited = page.locator("tbody tr").filter({ hasText: "76.4" });
    await edited.getByRole("button", { name: "删" }).click();
    await edited.getByRole("button", { name: "确认删" }).click();

    const undoBar = page.getByRole("status").filter({ hasText: "秒内可撤销" });
    await expect(undoBar).toBeVisible();
    await expect(page.locator("tbody tr").filter({ hasText: "76.4" })).toHaveCount(0);

    await page.getByRole("button", { name: "撤销删除" }).click();
    await expect(page.locator("tbody tr").filter({ hasText: "76.4" })).toHaveCount(1);
    await expect(page.getByRole("status").filter({ hasText: "秒内可撤销" })).toHaveCount(0);
  });

  test("只剩两点时明说「只是两点连线」，三点时不出现", async ({ page }) => {
    await seedMetrics(page);
    await page.goto("/journal/body");

    const trend = page.locator("[data-trend-window='30']");
    await expect(trend).toHaveAttribute("data-trend-count", "3");
    await expect(page.getByText("只是两点连线")).toHaveCount(0);

    // 删掉最新那条，30 天窗口里只剩两点
    const newest = page.locator("tbody tr").first();
    await newest.getByRole("button", { name: "删" }).click();
    await newest.getByRole("button", { name: "确认删" }).click();

    await expect(trend).toHaveAttribute("data-trend-count", "2");
    await expect(page.getByText("点太少，这条线只是两点连线")).toBeVisible();
  });
});
