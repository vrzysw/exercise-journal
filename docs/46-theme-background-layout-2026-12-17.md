# 主题背景统一与桌面版式加宽（2026-12-17）

用户 4 条要求对应的改动记录。

## 1. 介绍页（`/promo`）补上浅色主题

- 以前怎么回事：`src/app/promo/promo.css` 用 `html:has([data-promo-page])` 和 `.promo-page` 把 token 硬写成深色，`html[data-theme="light"]` 被覆盖，所以切换按钮点了也只有属性变、画面不变。
- 现在：删掉那两段强制深色；`/promo` 跟随站点 `:root`（深）与 `[data-theme="light"]`（浅）token，舞台只保留 `background: rgb(var(--bg)); color: rgb(var(--text))`。
- 浅色舞台微调（`promo.css` 末尾）：装订线辉光改用 `--glow-a/--glow-b` 的暖橙/暖黄、光弧与描边水印降低不透明度、标题光晕减弱。
- 硬编码的 `bg-[#0b0a09]` 卡片底改为 `bg-[rgb(var(--card))]`（`src/app/promo/page.tsx`，共 7 处），由 token 给值：深色 `11 10 9`、浅色纯白。

## 2. 深色「暖黑舞台」推广到全站

- `globals.css` 的 `:root` 深色 token 改为宣传页那套：`bg 8 7 6`、`surface 18 16 14`、`surface-2 27 24 20`、`line 50 45 38`、`line-strong 82 73 62`、`text 242 239 232`、`muted 168 160 148`、`accent 255 90 31`。
- 新建全站固定背景层 `.site-bg`（`src/app/layout.tsx` 里 body 第一个子元素）：顶部细网格（56px、顶部浓往淡出、36s 平移）+ 右上/左下两团暖橙辉光（9s 呼吸）。纯 CSS，不拦截事件，`z-index: -1`；`html` 铺底色、`body` 透明让该层露出。
- `/promo` 自带同款舞台，`html:has([data-promo-page]) .site-bg { display: none }` 避免叠加。
- `prefers-reduced-motion` 由 `globals.css` 既有全局规则把动画时长压到 0.01ms，不影响内容可见性。

## 3. 浅色主题的新背景

- 浅色 token 改为暖纸系：`bg 247 244 238`、`surface 255 255 255`、`surface-2 243 239 231`、`line 224 217 205`、`line-strong 180 169 152`、`text 23 19 15`、`muted 107 97 84`、`accent 179 58 12`；新增 `card 255 255 255`、`glow-a 255 138 76`、`glow-b 255 190 120`。
- 全站背景层在浅色下用淡橙（右上）与暖黄（左下）晕染；网格线改用 `--line / 0.75`，比深色略实，像暖纸网格。
- 对比度：text/muted/accent 在底色上的对比度保持 AA 以上；`a11y.spec.ts` 与 `contrast.spec.ts` 31 条全过。

## 4. 桌面端减少两边留白（不影响手机）

- `tailwind.config.ts`：`maxWidth.page` `1180px → 1520px`（先改 1360，实测仍偏窄后定稿 1520）。
- `src/app/layout.tsx` `<main>` 内边距：`px-5` 增加 `sm:px-8 lg:px-10 2xl:px-12`。
- `SiteHeader`、`SiteFooter` 同步 `sm:px-8 lg:px-10 2xl:px-12`，保证页头/内容/页脚左边线对齐。
- `/promo` 内部容器 `max-w-[1080px] → max-w-[1200px]`（6 处）。
- 纯文字页（about/privacy/terms/disclaimer）正文自带 `max-w-2xl`，加宽后行长不变；卡片/表格/网格页获得更多横向空间。
- 手机端（<640px）宽度与内边距不变：390px 宽下首页、肌肉页 `scrollWidth - clientWidth = 0`，无横向滚动。

## 4.1 第一版上线后用户反馈「其他页面没有背景、留白没变」的根因与修复

- 根因：`<body>` 上带着 Tailwind 的 `bg-bg`，不透明底色把 `z-index:-1` 的 `.site-bg` 整个盖住（本地只看了首页，首页自带装饰网格，误判已生效）。
- 修复：把 `bg-bg` 从 `<body>` 去掉；底色统一由 `html { background: rgb(var(--bg)) }` 负责，`body` 透明，`.site-bg` 露出。
- 同时把辉光调得更明显：`.site-bg` 两层径向晕染 `0.18 / 0.14`，右上主辉光 `0.34`、左下 `0.26`。
- 留白从 1360 再加宽到 1520（2xl 内边距 48px）；`/promo` 加 `overflow-x: clip` 消除装饰导致的横向溢出（实测 190 → 0）。
- `public/sw.js` 版本号 `exercise-shell-v6 → v7`：强制在线用户更新离线壳缓存，避免继续吃旧版静态资源。

## 配套改动

- `src/app/manifest.ts`、`src/app/layout.tsx` 的 `themeColor`：`#0B0B0C → #080706`（与新 `--bg` 对齐）。
- 测试同步：`tests/unit/pwa.test.ts`、`tests/e2e/pwa.spec.ts` 的期望色改为 `#080706`；`tests/e2e/promo.spec.ts` 的「浅色仍固定深色舞台」用例改为「浅色主题下宣传页跟着变浅」，断言浅色底 `rgb(247, 244, 238)`、浅色字 `rgb(23, 19, 15)`，并验证切回深色后是 `rgb(8, 7, 6)`。

## 验证

- `npm run verify`：typecheck / lint / 单测全绿。
- `npm run build`：通过。
- 定向 e2e：`promo.spec.ts` + `theme.spec.ts` + `pwa.spec.ts` 16 passed；`a11y.spec.ts` + `contrast.spec.ts` 31 passed。
- 截图核对（本地 3100，桌面 1440×1000 / 手机 390×844）：`/`、`/promo`、`/muscles`、`/nutrition`、`/journal` 深浅两套背景；首页/肌肉/营养/日志均出现在新宽度下。

## 没动的

- `/login` 页面自身 `max-w-[720px]` 的登录卡片宽度不变（表单太宽反而难填）。
- 3D 肌肉缩略图（白底 JPG）在深色卡片上仍是白底小图，不在本次四条范围内。
- 没有重新跑全量 e2e（只跑了主题/宣传/PWA/无障碍/对比度相关 47 条）。

## 4.2 线上浅色失效的第二个原因：Sentry Loader 水合冲突（2026-12-17 晚）

- 现象：背景层已可见、宽度已生效，但线上切换/记忆浅色后页面仍是深色；实测 `document.documentElement.dataset.theme` 为 `undefined`，`html` 背景仍是 `rgb(8, 7, 6)`，控制台报 React #418。
- 根因：配了 `NEXT_PUBLIC_SENTRY_LOADER_URL` 后，layout `<head>` 里的同步 Sentry Loader 在解析期往 `<head>` 注入子脚本；React 水合时服务端 HTML 与客户端不一致（#418），整棵树重渲染，`<html data-theme>` 被清掉，浅色 token 不再生效。本地未配该环境变量所以复现不到。
- 修复：新增 `src/components/shell/SentryLoader.tsx`（客户端 `useEffect` 在水合之后再把 Loader `<script>` 追加到 `<head>`）；layout 只保留内联 `sentryInitSnippet()`（仅挂 `window.sentryOnLoad`，不改 DOM），Loader 由 `<SentryLoader src={sentryLoader} />` 注入。早期错误改由 init 回调接管，代价是首帧极早期错误不再被 Loader 缓存。
- 验证：线上 `data-theme` 恢复正常、浅色令牌 `rgb(247, 244, 238)` 生效、无 #418；深/浅两套均无横向溢出。
