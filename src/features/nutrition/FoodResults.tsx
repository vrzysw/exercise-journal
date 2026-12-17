"use client";

import { useState } from "react";
import type { Food } from "@/domain";
import { FoodCard } from "./FoodCard";

/** 首屏显示条数；之后每次点「再看」多显示这么多条 */
export const FOOD_PAGE_SIZE = 24;

/**
 * 食物卡片网格 + 渐次展开（2026-12-17）。
 *
 * 之前「再看 24 条」是一个带 ?show= 的链接，点完整页会跳回最上方；
 * 改成客户端本地展开：只把已展开的部分挂到 DOM 上，点击只是 setState，
 * 不导航、不改地址栏、不重排已有卡片，滚动位置原地不动。
 */
export function FoodResults({ foods }: { foods: readonly Food[] }) {
  const [shown, setShown] = useState(FOOD_PAGE_SIZE);
  const visible = foods.slice(0, shown);
  const remaining = foods.length - visible.length;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-food-grid>
        {visible.map((f) => (
          <FoodCard key={f.id} food={f} />
        ))}
      </div>
      {remaining > 0 && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            data-food-more
            onClick={() => setShown((n) => Math.min(foods.length, n + FOOD_PAGE_SIZE))}
            className="border border-line px-4 py-2 text-[12px] text-ink transition-colors hover:border-accent hover:text-accent"
          >
            再看 24 条（还有 {remaining} 条）
          </button>
        </div>
      )}
    </>
  );
}
