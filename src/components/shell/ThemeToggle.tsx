"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * 主题开关（docs/17 #20，M4-17）。
 *
 * 三条约定：
 * 1. **首帧不许闪**：`layout.tsx` 里那段内联脚本在 `<head>` 就把 `data-theme` 写好，
 *    这里只负责读当前值与改值（否则会先画一帧深色再跳浅色）。
 * 2. **只写 localStorage 的键名，不写颜色**：颜色全在 `globals.css` 的 token 里，
 *    组件不该知道「浅色是什么颜色」。
 * 3. **首次访问跟随系统**：没存过就按 `prefers-color-scheme`，但一旦用户点过，
 *    就以用户的选择为准（不再被系统改回去）。
 */

export const THEME_KEY = "exercise.theme";
export type ThemeChoice = "dark" | "light";

function applyTheme(theme: ThemeChoice) {
  document.documentElement.dataset.theme = theme;
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeChoice>("dark");

  useEffect(() => {
    // 内联脚本已经写好属性，这里把状态对齐（避免按钮文案与实际不一致）
    const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    setTheme(current);
  }, []);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeChoice = prev === "light" ? "dark" : "light";
      applyTheme(next);
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch {
        // 存不上不影响本次切换：只是下次打开又回到深色
      }
      return next;
    });
  }, []);

  const label = theme === "light" ? "切到深色主题" : "切到浅色主题";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      data-theme-toggle={theme}
      className="tap border border-line px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted transition-colors hover:border-line-strong hover:text-ink"
    >
      {theme === "light" ? "深" : "浅"}
    </button>
  );
}
