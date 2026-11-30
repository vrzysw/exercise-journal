import { describe, expect, it } from "vitest";
import {
  buildExerciseHistory,
  computePersonalRecords,
  describeSessionRecords,
  estimateOneRm,
  listTrainedExercises,
  setVolume,
} from "@/domain";
import type { WorkoutLog, WorkoutSet } from "@/domain";

/**
 * M4-6 训练进度的口径测试。
 *
 * 这些用例存在的理由不是"覆盖率"，而是**把口径钉死**：
 * 自重怎么算、0 次组怎么算、并列纪录归哪一天、同一天两练谁先谁后。
 * 每一条如果靠点页面去看，下一次改需求就会悄悄变成另一种算法。
 */

function workout(
  id: string,
  date: string,
  sets: WorkoutSet[],
  createdAt = `${date}T10:00:00.000Z`,
): WorkoutLog {
  return {
    id,
    date,
    sessionName: "测试",
    sets,
    durationMin: 60,
    note: null,
    createdAt,
    updatedAt: createdAt,
    revision: 1,
  };
}

const bench = (reps: number, weightKg: number): WorkoutSet => ({
  exerciseId: "bench-press",
  reps,
  weightKg,
});

const pullUp = (reps: number): WorkoutSet => ({
  exerciseId: "pull-up",
  reps,
  weightKg: 0,
});

describe("setVolume / estimateOneRm", () => {
  it("容量 = 重量 × 次数", () => {
    expect(setVolume(80, 5)).toBe(400);
    expect(setVolume(2.5, 12)).toBe(30);
  });

  it("自重（重量 0）、0 次、负数、NaN 都记 0", () => {
    expect(setVolume(0, 10)).toBe(0);
    expect(setVolume(80, 0)).toBe(0);
    expect(setVolume(-20, 5)).toBe(0);
    expect(setVolume(Number.NaN, 5)).toBe(0);
    expect(setVolume(80, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("Epley：1 次就是原重量，5 次约 +16.7%", () => {
    expect(estimateOneRm(100, 1)).toBe(100);
    expect(estimateOneRm(100, 5)).toBeCloseTo(116.67, 2);
  });

  it("次数超过 12、或者没有重量，就不给 1RM（宁可给 null）", () => {
    expect(estimateOneRm(100, 13)).toBeNull();
    expect(estimateOneRm(100, 0)).toBeNull();
    expect(estimateOneRm(0, 5)).toBeNull();
    expect(estimateOneRm(Number.NaN, 5)).toBeNull();
  });
});

describe("buildExerciseHistory", () => {
  it("只取目标动作，且丢掉 0 次的组", () => {
    const logs = [
      workout("w1", "2026-11-20", [
        bench(5, 80),
        bench(0, 80),
        { exerciseId: "squat", reps: 5, weightKg: 100 },
      ]),
    ];
    const history = buildExerciseHistory(logs, "bench-press");
    expect(history).toHaveLength(1);
    expect(history[0].setCount).toBe(1);
    expect(history[0].reps).toBe(5);
    expect(history[0].volumeKg).toBe(400);
  });

  it("整次训练里没有有效组时，这次训练不出现在历史里", () => {
    const logs = [workout("w1", "2026-11-20", [bench(0, 80)]), workout("w2", "2026-11-21", [])];
    expect(buildExerciseHistory(logs, "bench-press")).toEqual([]);
  });

  it("按日期升序；同一天按 createdAt 排", () => {
    const logs = [
      workout("w-b", "2026-11-21", [bench(5, 70)], "2026-11-21T08:00:00.000Z"),
      workout("w-c", "2026-11-21", [bench(5, 72)], "2026-11-21T18:00:00.000Z"),
      workout("w-a", "2026-11-19", [bench(5, 68)]),
    ];
    expect(buildExerciseHistory(logs, "bench-press").map((s) => s.workoutId)).toEqual([
      "w-a",
      "w-b",
      "w-c",
    ]);
  });

  it("一次训练里的汇总：最大重量那组、最佳单组容量、最多次数、1RM 峰值", () => {
    const logs = [
      workout("w1", "2026-11-20", [bench(8, 60), bench(5, 80), bench(20, 40)]),
    ];
    const [session] = buildExerciseHistory(logs, "bench-press");
    expect(session.setCount).toBe(3);
    expect(session.reps).toBe(33);
    expect(session.volumeKg).toBe(8 * 60 + 5 * 80 + 20 * 40);
    expect(session.topSetKg).toBe(80);
    expect(session.topSetReps).toBe(5);
    expect(session.bestSetVolumeKg).toBe(800);
    expect(session.maxReps).toBe(20);
    // 20 次那组超出区间不给 1RM，剩下两组里 80×5 最高（80×(1+5/30)=93.33，原样保留不舍入）
    expect(session.estimatedOneRmKg).toBeCloseTo(93.333, 2);
  });

  it("自重动作：容量恒为 0、没有 1RM，但次数照样算", () => {
    const logs = [workout("w1", "2026-11-20", [pullUp(10), pullUp(8)])];
    const [session] = buildExerciseHistory(logs, "pull-up");
    expect(session.volumeKg).toBe(0);
    expect(session.topSetKg).toBe(0);
    expect(session.estimatedOneRmKg).toBeNull();
    expect(session.reps).toBe(18);
    expect(session.maxReps).toBe(10);
  });
});

describe("computePersonalRecords", () => {
  const logs = [
    workout("w1", "2026-11-10", [bench(5, 80)]),
    workout("w2", "2026-11-17", [bench(3, 90)]),
    workout("w3", "2026-11-24", [bench(8, 85)]),
  ];

  it("空历史：全部 null、计数归零，而不是显示 0 kg", () => {
    const pr = computePersonalRecords([]);
    expect(pr.maxWeight).toBeNull();
    expect(pr.bestSetVolume).toBeNull();
    expect(pr.maxReps).toBeNull();
    expect(pr.bestOneRm).toBeNull();
    expect(pr.sessions).toBe(0);
    expect(pr.firstDate).toBeNull();
    expect(pr.lastDate).toBeNull();
  });

  it("最大重量取最重的一组，并记住那组的次数", () => {
    const pr = computePersonalRecords(buildExerciseHistory(logs, "bench-press"));
    expect(pr.maxWeight).toEqual({ value: 90, date: "2026-11-17" });
    expect(pr.maxWeightReps).toBe(3);
  });

  it("最佳单组容量可能来自更轻的一组（85×8 > 90×3）", () => {
    const pr = computePersonalRecords(buildExerciseHistory(logs, "bench-press"));
    expect(pr.bestSetVolume).toEqual({ value: 680, date: "2026-11-24" });
    expect(pr.bestSessionVolume).toEqual({ value: 680, date: "2026-11-24" });
  });

  it("并列纪录归更早的那一天（语义是「第一次做到」）", () => {
    const tie = [
      workout("a", "2026-11-01", [bench(5, 80)]),
      workout("b", "2026-11-15", [bench(5, 80)]),
    ];
    const pr = computePersonalRecords(buildExerciseHistory(tie, "bench-press"));
    expect(pr.maxWeight).toEqual({ value: 80, date: "2026-11-01" });
  });

  it("并列的「最佳单次容量」也归更早那天——两次总量相同，先做到的那次算纪录", () => {
    // 两次总量都是 400：80×5 与 100×4，日期不同
    const tie = [
      workout("a", "2026-11-02", [bench(5, 80)]),
      workout("b", "2026-11-20", [bench(4, 100)]),
    ];
    const pr = computePersonalRecords(buildExerciseHistory(tie, "bench-press"));
    expect(pr.bestSessionVolume).toEqual({ value: 400, date: "2026-11-02" });
    // 单组最大重量是另一回事：100 更重，归 11-20
    expect(pr.maxWeight).toEqual({ value: 100, date: "2026-11-20" });
  });

  it("累计量：次数、组数、总容量、首末日期", () => {
    const pr = computePersonalRecords(buildExerciseHistory(logs, "bench-press"));
    expect(pr.sessions).toBe(3);
    expect(pr.setCount).toBe(3);
    expect(pr.reps).toBe(16);
    expect(pr.volumeKg).toBe(80 * 5 + 90 * 3 + 85 * 8);
    expect(pr.firstDate).toBe("2026-11-10");
    expect(pr.lastDate).toBe("2026-11-24");
  });

  it("全是自重时：没有重量纪录，但有次数纪录", () => {
    const pr = computePersonalRecords(
      buildExerciseHistory(
        [workout("a", "2026-11-01", [pullUp(9)]), workout("b", "2026-11-08", [pullUp(12)])],
        "pull-up",
      ),
    );
    expect(pr.maxWeight).toBeNull();
    expect(pr.bestSetVolume).toBeNull();
    expect(pr.bestOneRm).toBeNull();
    expect(pr.maxReps).toEqual({ value: 12, date: "2026-11-08" });
    expect(pr.volumeKg).toBe(0);
  });
});

describe("listTrainedExercises", () => {
  const logs = [
    workout("w1", "2026-11-10", [bench(5, 80), bench(5, 80), pullUp(10)]),
    workout("w2", "2026-11-20", [bench(0, 100), pullUp(8)]),
  ];

  it("「练了几次」按训练条数算，不按组数累加", () => {
    const rows = listTrainedExercises(logs);
    const benchRow = rows.find((r) => r.exerciseId === "bench-press");
    expect(benchRow?.sessions).toBe(1);
    expect(benchRow?.setCount).toBe(2);
  });

  it("0 次的组不进列表、也不影响读数", () => {
    const rows = listTrainedExercises(logs);
    const benchRow = rows.find((r) => r.exerciseId === "bench-press");
    expect(benchRow?.topSetKg).toBe(80);
    expect(benchRow?.volumeKg).toBe(800);
    expect(benchRow?.maxReps).toBe(5);
  });

  it("按最近一次训练倒序", () => {
    const rows = listTrainedExercises([
      workout("w1", "2026-11-10", [bench(5, 80)]),
      workout("w2", "2026-11-20", [pullUp(10)]),
    ]);
    expect(rows.map((r) => r.exerciseId)).toEqual(["pull-up", "bench-press"]);
  });

  it("什么都没有时返回空数组", () => {
    expect(listTrainedExercises([])).toEqual([]);
  });
});

/**
 * 多 agent 复查（2026-11-30）挑出来的边界。每一条都对应一种「静默算错」：
 * 数字看起来正常，但口径已经错了，页面上查不出来。
 */
describe("边界与脏数据（复查补测）", () => {
  it("倒序传进来的历史仍然取更早那天的纪录", () => {
    // computePersonalRecords 是导出的公开函数，不能依赖调用方先排序
    const history = buildExerciseHistory(
      [
        workout("a", "2026-11-01", [bench(5, 80)]),
        workout("b", "2026-11-15", [bench(5, 80)]),
      ],
      "bench-press",
    );
    const reversed = [...history].reverse();
    const pr = computePersonalRecords(reversed);
    expect(pr.maxWeight).toEqual({ value: 80, date: "2026-11-01" });
    expect(pr.firstDate).toBe("2026-11-01");
    expect(pr.lastDate).toBe("2026-11-15");
  });

  it("同一天两次训练按真实时刻排，而不是按时间戳字符串排", () => {
    // 「09:00+08:00」= 01:00Z，比「03:00Z」早两小时；但按字符串比，09 排在 03 后面——
    // 顺序错了「第一次做到」就归错人，所以要比解析后的时间戳
    const history = buildExerciseHistory(
      [
        workout("str-later", "2026-11-21", [bench(5, 70)], "2026-11-21T03:00:00Z"),
        workout("str-earlier", "2026-11-21", [bench(5, 60)], "2026-11-21T09:00:00+08:00"),
      ],
      "bench-press",
    );
    expect(history.map((h) => h.workoutId)).toEqual(["str-earlier", "str-later"]);
  });

  it("脏数据（重量 NaN/null、次数小数）整组丢弃，不当成自重组", () => {
    const dirty = workout("w", "2026-11-10", [
      { exerciseId: "bench-press", reps: 5, weightKg: Number.NaN },
      // 故意构造「重量是 null」的历史数据（老版本可能写进来）
      { exerciseId: "bench-press", reps: 5, weightKg: null as unknown as number },
      { exerciseId: "bench-press", reps: 2.5, weightKg: 60 },
      bench(5, 80),
    ]);
    const history = buildExerciseHistory([dirty], "bench-press");
    expect(history).toHaveLength(1);
    expect(history[0].setCount).toBe(1);
    expect(history[0].maxReps).toBe(5);
    expect(history[0].volumeKg).toBe(400);
    expect(history[0].topSetKg).toBe(80);
  });

  it("1RM 比较用原始值：82.5×6（99.00）不能盖过 85×5（99.17）", () => {
    // 曾经在写进 session 时把 1RM 舍到 0.5，两个都被舍成 99.0 → 判成并列 → 报更早那天
    const history = buildExerciseHistory(
      [
        workout("a", "2026-11-01", [bench(6, 82.5)]),
        workout("b", "2026-11-15", [bench(5, 85)]),
      ],
      "bench-press",
    );
    const pr = computePersonalRecords(history);
    expect(pr.bestOneRm?.date).toBe("2026-11-15");
    expect(pr.bestOneRm?.value).toBeCloseTo(99.17, 1);
  });

  it("示例数据（demo- 前缀）在域层就被剔掉，不靠组件记得过滤", () => {
    const logs = [
      workout("demo-1", "2026-11-01", [bench(1, 200)]),
      workout("w", "2026-11-05", [bench(5, 80)]),
    ];
    const history = buildExerciseHistory(logs, "bench-press");
    expect(history).toHaveLength(1);
    expect(history[0].topSetKg).toBe(80);

    const rows = listTrainedExercises(logs);
    expect(rows).toHaveLength(1);
    expect(rows[0].topSetKg).toBe(80);
  });

  it("容量不做双重舍入：两行各 1.25 时，总和不被行内的 .1 精度吃掉", () => {
    const logs = [
      workout("w1", "2026-11-01", [bench(1, 1.25)]),
      workout("w2", "2026-11-02", [bench(1, 1.25)]),
    ];
    const pr = computePersonalRecords(buildExerciseHistory(logs, "bench-press"));
    expect(pr.volumeKg).toBeCloseTo(2.5, 10);
  });
});

/**
 * docs/17 #34：未来日期的训练不该被算成「已经发生」。
 *
 * 起因：计划里排到下周的一课被误记成已完成时，进度页会立刻冒出 PR，
 * 而用户其实还没练。过滤放在域层（`options.today`），组件不许自己再写一遍。
 */
describe("未来日期的口径（#34）", () => {
  it("给了 today：今天之后的训练不进历史，也不进「练过哪些动作」", () => {
    const logs = [
      workout("past", "2026-11-01", [bench(5, 80)]),
      workout("future", "2026-12-20", [bench(5, 200)]),
    ];

    const withToday = buildExerciseHistory(logs, "bench-press", { today: "2026-12-01" });
    expect(withToday.map((s) => s.workoutId)).toEqual(["past"]);

    const rows = listTrainedExercises(logs, { today: "2026-12-01" });
    expect(rows).toHaveLength(1);
    expect(rows[0].topSetKg).toBe(80);
  });

  it("不给 today 就不过滤（纯函数不猜今天）", () => {
    const logs = [
      workout("past", "2026-11-01", [bench(5, 80)]),
      workout("future", "2026-12-20", [bench(5, 200)]),
    ];
    expect(buildExerciseHistory(logs, "bench-press")).toHaveLength(2);
  });

  it("「今天」当天的训练照样算（边界是 > 不是 >=）", () => {
    const logs = [workout("today", "2026-12-01", [bench(5, 90)])];
    const history = buildExerciseHistory(logs, "bench-press", { today: "2026-12-01" });
    expect(history).toHaveLength(1);
  });
});

/**
 * docs/17 #33：最近这一次破了哪几项纪录。
 *
 * 三条口径：严格大于才算破 / 第一次训练不算破 / 自重动作没有重量与 1RM 纪录。
 */
describe("破纪录标记（#33）", () => {
  const flagsOf = (logs: WorkoutLog[]) =>
    describeSessionRecords(buildExerciseHistory(logs, "bench-press"));

  it("第一次训练不算破纪录（没有「之前」）", () => {
    const flags = flagsOf([workout("w1", "2026-11-01", [bench(5, 80)])]);
    expect(flags).toEqual({ maxWeight: false, bestSetVolume: false, maxReps: false, bestOneRm: false });
  });

  it("重量涨了就标记，其他项各自独立判断", () => {
    const flags = flagsOf([
      workout("w1", "2026-11-01", [bench(10, 60)]),
      workout("w2", "2026-11-08", [bench(5, 85)]),
    ]);
    expect(flags.maxWeight).toBe(true); // 85 > 60
    expect(flags.bestOneRm).toBe(true); // 85×(1+5/30)=99.17 > 60×(1+10/30)=80
    expect(flags.maxReps).toBe(false); // 5 < 10
    expect(flags.bestSetVolume).toBe(false); // 85×5=425 < 60×10=600，单组容量没破
  });

  it("同重量再练一次不算破（保持不是刷新）", () => {
    const flags = flagsOf([
      workout("w1", "2026-11-01", [bench(5, 85)]),
      workout("w2", "2026-11-08", [bench(5, 85)]),
    ]);
    expect(flags.maxWeight).toBe(false);
    expect(flags.bestOneRm).toBe(false);
    expect(flags.bestSetVolume).toBe(false);
    expect(flags.maxReps).toBe(false);
  });

  it("次数涨了也算破（自重动作只有次数与容量两项）", () => {
    const logs = [
      workout("w1", "2026-11-01", [pullUp(8)]),
      workout("w2", "2026-11-08", [pullUp(9)]),
    ];
    const flags = describeSessionRecords(buildExerciseHistory(logs, "pull-up"));
    expect(flags.maxReps).toBe(true);
    expect(flags.maxWeight).toBe(false); // 自重没有重量纪录
    expect(flags.bestOneRm).toBe(false); // 没有重量就没有 1RM
  });

  it("空历史与单次历史都不崩", () => {
    expect(describeSessionRecords([])).toEqual({
      maxWeight: false,
      bestSetVolume: false,
      maxReps: false,
      bestOneRm: false,
    });
  });
});
