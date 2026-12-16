"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * 滚动进入视口时的淡入上浮（M12-8 试验 ①：scrollReveal）。
 *
 * 三条纪律：
 * 1. **无 JS / 减弱动效 / 试验关闭时内容必须可见**：默认不隐藏；
 *    只有挂载后才给根节点加 `.promo-motion-ready`，CSS 才把未进入视口的
 *    `[data-reveal]` 元素藏起来。所以爬虫、禁用 JS 的浏览器、系统开了
 *    「减弱动态效果」的用户看到的都是完整内容。
 * 2. **只观察一次**：元素露出后立即 unobserve，滚动回来看不再闪。
 * 3. **支持单独撤掉**：开关在 src/lib/promo.ts 的 PROMO_EXPERIMENTS；
 *    关闭时页面不渲染本组件，退化为纯静态内容。
 */
export function PromoMotion({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (targets.length === 0) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || typeof IntersectionObserver === "undefined") {
      for (const el of targets) el.classList.add("is-revealed");
      return;
    }

    // 先观察、再挂 ready：已经在视口里的元素会在首帧回调里立刻露出，
    // 用户不会看到「先闪一下再出现」。
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );

    root.classList.add("promo-motion-ready");
    for (const el of targets) observer.observe(el);

    return () => {
      observer.disconnect();
      root.classList.remove("promo-motion-ready");
    };
  }, []);

  return (
    <div ref={rootRef} data-promo-motion>
      {children}
    </div>
  );
}
