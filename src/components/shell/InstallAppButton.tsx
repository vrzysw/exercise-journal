"use client";

import { useEffect, useState } from "react";

/**
 * 「装到桌面」按钮（docs/17 #21）。
 *
 * 浏览器只在**满足安装条件**时派发 `beforeinstallprompt`，而且这个事件必须
 * `preventDefault()` 存下来（否则 Chrome 自己弹一个迷你提示，样式不由我们控制）。
 * 所以：
 *  - 没收到事件 → 什么都不渲染（桌面上用 Safari/Firefox 的人不该看到一个点了没反应的按钮）；
 *  - 收到事件 → 渲染按钮，点它 `prompt()`；
 *  - 装完（`appinstalled`）→ 永久隐藏，别问第二遍；
 *  - 用户拒绝过一次 → `userChoice.outcome === "dismissed"` 时也记住，本次会话不再纠缠。
 *
 * 为什么是客户端组件：`beforeinstallprompt` 只在浏览器里有，SSR 阶段无从判断。
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!promptEvent || installed || dismissed) return null;

  return (
    <button
      type="button"
      data-install-app
      className="tap hover:text-ink"
      onClick={() => {
        void (async () => {
          const event = promptEvent;
          // 事件是一次性的：prompt() 之后同一份 event 不能再用，先清掉
          setPromptEvent(null);
          await event.prompt();
          const choice = await event.userChoice;
          if (choice.outcome === "dismissed") setDismissed(true);
        })();
      }}
    >
      装到桌面
    </button>
  );
}
