import { describe, expect, it } from "vitest";

import {
  MUSCLE_GROUPS,
  type MuscleGroupId,
  type Region,
} from "@/domain";
import { listMuscles } from "@/data/repositories";
import {
  ATLAS_VIEW_BY_ID,
  ATLAS_VIEW_HEIGHT,
  ATLAS_VIEW_IDS,
  ATLAS_VIEWS,
  ATLAS_VIEW_WIDTH,
  DEFAULT_MUSCLE_VIEW_HINT,
  MUSCLE_VIEW_HINTS,
  viewHintForMuscle,
} from "@/components/atlas/atlas-views.data";
import type { PartShape } from "@/components/atlas/muscle-map.data";

/**
 * M9-7 三视图数据 + 定位提示的单测。
 *
 * 只测纯数据（不 import .tsx）：vitest 的 oxc 不能解析 Next 的 jsx:preserve，
 * 渲染正确性交给 tests/e2e/muscle-atlas.spec.ts。
 */

function shapeBox(shape: PartShape) {
  if (shape.kind === "circle") {
    return {
      left: shape.cx - shape.r,
      right: shape.cx + shape.r,
      top: shape.cy - shape.r,
      bottom: shape.cy + shape.r,
    };
  }
  return {
    left: shape.x,
    right: shape.x + shape.w,
    top: shape.y,
    bottom: shape.y + shape.h,
  };
}

describe("三视图几何数据", () => {
  it("恰好三个视图，id 与顺序稳定", () => {
    expect(ATLAS_VIEW_IDS).toEqual(["front", "side", "back"]);
    expect(ATLAS_VIEWS.map((view) => view.id)).toEqual([...ATLAS_VIEW_IDS]);
    expect(new Set(ATLAS_VIEWS.map((view) => view.id)).size).toBe(3);
  });

  it("每个视图都有头、有部件，且部件 id 全局唯一", () => {
    const partIds = new Set<string>();
    for (const view of ATLAS_VIEWS) {
      expect(view.parts.length, `${view.id} 应该有部件`).toBeGreaterThan(0);
      expect(view.head.r, `${view.id} 头部半径`).toBeGreaterThan(0);
      expect(view.head.cx - view.head.r).toBeGreaterThanOrEqual(0);
      expect(view.head.cx + view.head.r).toBeLessThanOrEqual(ATLAS_VIEW_WIDTH);
      expect(view.head.cy - view.head.r).toBeGreaterThanOrEqual(0);
      expect(view.head.cy + view.head.r).toBeLessThanOrEqual(ATLAS_VIEW_HEIGHT);

      for (const part of view.parts) {
        expect(partIds.has(part.id), `重复的部件 id：${part.id}`).toBe(false);
        partIds.add(part.id);
      }
    }
  });

  it("所有形状都在 viewBox 内", () => {
    for (const view of ATLAS_VIEWS) {
      for (const part of view.parts) {
        const box = shapeBox(part.shape);
        expect(box.left, `${part.id} 左边界`).toBeGreaterThanOrEqual(0);
        expect(box.top, `${part.id} 上边界`).toBeGreaterThanOrEqual(0);
        expect(box.right, `${part.id} 右边界`).toBeLessThanOrEqual(ATLAS_VIEW_WIDTH);
        expect(box.bottom, `${part.id} 下边界`).toBeLessThanOrEqual(ATLAS_VIEW_HEIGHT);
      }
    }
  });

  it("8 个肌群都至少出现在一个视图里", () => {
    const groups = new Set(ATLAS_VIEWS.flatMap((view) => view.parts.map((part) => part.group)));
    for (const group of MUSCLE_GROUPS) {
      expect(groups.has(group.id), `${group.label} 没有对应部件`).toBe(true);
    }
  });

  it("每个肌群都有定位提示，且 preferredView 在其中一面", () => {
    for (const group of MUSCLE_GROUPS) {
      const hint = MUSCLE_VIEW_HINTS[group.id];
      expect(hint.views.length, group.id).toBeGreaterThan(0);
      expect(hint.views, group.id).toContain(hint.preferredView);
      for (const viewId of hint.views) {
        expect(
          ATLAS_VIEW_BY_ID[viewId].parts.some((part) => part.group === group.id),
          `${group.id} 在 ${viewId} 里没有部件`,
        ).toBe(true);
      }
    }
  });
});

describe("肌肉 → 视图提示", () => {
  it("60 块肌肉每块至少有一面能看，且与 region/group 对齐", async () => {
    const muscles = await listMuscles();
    expect(muscles).toHaveLength(60);

    for (const muscle of muscles) {
      const hint = viewHintForMuscle(muscle);
      const label = `${muscle.slug}（${muscle.region}/${muscle.group}）`;

      expect(hint.views.length, label).toBeGreaterThan(0);
      expect(hint.views, label).toContain(hint.preferredView);
      for (const viewId of hint.views) {
        expect(
          ATLAS_VIEW_BY_ID[viewId].parts.some((part) => part.group === muscle.group),
          `${label} 在 ${viewId} 里没有可高亮的部件`,
        ).toBe(true);
      }

      if (muscle.region === "head-neck") {
        expect(hint.band, label).toBe("upper");
      }
      if (muscle.region === "lower-limb") {
        expect(hint.band, label).toBe("lower");
      }
      if (muscle.region === "upper-limb") {
        expect(hint.band, label).toBe("upper");
      }
    }
  });

  it("默认视角与身体面一致", () => {
    expect(MUSCLE_VIEW_HINTS.chest.preferredView).toBe("front");
    expect(MUSCLE_VIEW_HINTS.abdomen.preferredView).toBe("front");
    expect(MUSCLE_VIEW_HINTS.back.preferredView).toBe("back");
    expect(MUSCLE_VIEW_HINTS.glute.preferredView).toBe("back");

    expect(MUSCLE_VIEW_HINTS.chest.views).toContain("front");
    expect(MUSCLE_VIEW_HINTS.abdomen.views).toContain("front");
    expect(MUSCLE_VIEW_HINTS.back.views).toContain("back");
    expect(MUSCLE_VIEW_HINTS.glute.views).toContain("back");

    // 四肢肌群在三视图里都能看到（侧面用来判断前后位置）。
    for (const group of ["shoulder", "arm", "thigh", "calf"] as const) {
      expect(MUSCLE_VIEW_HINTS[group].views, group).toHaveLength(3);
    }

    expect(MUSCLE_VIEW_HINTS.abdomen.side).toBe("center");
    expect(MUSCLE_VIEW_HINTS.chest.side).toBe("bilateral");
    expect(MUSCLE_VIEW_HINTS.back.band).toBe("middle");
    expect(MUSCLE_VIEW_HINTS.calf.band).toBe("lower");
  });

  it("未知 group / region 有兜底，不会抛错", () => {
    const unknownGroup = viewHintForMuscle({
      region: "trunk" as Region,
      group: "spleen" as MuscleGroupId,
    });
    expect(unknownGroup).toEqual(DEFAULT_MUSCLE_VIEW_HINT);
    expect(unknownGroup.views).toEqual(["front", "side", "back"]);
    expect(unknownGroup.preferredView).toBe("front");
    expect(unknownGroup.side).toBe("bilateral");
    expect(unknownGroup.band).toBe("middle");

    const unknownRegion = viewHintForMuscle({
      region: "tail" as Region,
      group: "chest",
    });
    expect(unknownRegion.views).toEqual(MUSCLE_VIEW_HINTS.chest.views);
    expect(unknownRegion.preferredView).toBe("front");
    expect(unknownRegion.band).toBe("upper");
  });
});
