"use client";

import { useEffect, useState } from "react";
import { hasLocalStorage } from "@/data/storage/journal-storage";

/**
 * 「这个浏览器存不了东西」的提示条（阶段二 M0-3）。
 *
 * 为什么需要它：日志整条链路都靠 localStorage。无痕模式或站点数据被禁用时，
 * 读出来永远是空的、写进去也永远是空的——用户看到的是"我明明记过，全没了"，
 * 却不会有任何报错。这条提示把沉默的失败变成一句人话。
 *
 * 为什么在 useEffect 里判断：服务端渲染时 `window` 不存在，
 * 直接读会 hydration mismatch（服务端说"能存"、客户端说"不能"）。
 * 所以初始一律返回 null，挂载后再决定渲不渲染。
 */
export function StorageNotice() {
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    setUnavailable(!hasLocalStorage());
  }, []);

  if (!unavailable) return null;

  return (
    <div
      role="alert"
      className="border border-accent/40 border-l-2 bg-accent/[0.08] px-4 py-3"
    >
      <p className="text-[12px] leading-relaxed text-ink/85">
        <b className="text-accent">这个浏览器现在存不了数据</b>
        （无痕模式、或本站的站点数据被禁用了）。
      </p>
      <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
        下面这些记录的<b className="text-ink/80">读、写都会落空</b>：列表永远是空的，刚记的一条刷新就没了。
        想真的保存，请换一个普通窗口打开本站；如果只是随手看看，看完别关，本页内容还能用。
      </p>
    </div>
  );
}
