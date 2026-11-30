# PWA 与离线壳（M4-1）

> 目标不是"做一个离线应用"，而是**断网时不至于迎面撞上浏览器的恐龙页**。
> 数据本来就在本机（M2），云同步有队列兜底（M3-4），缺的只是一层壳。

## 1. 三件东西

| 文件 | 作用 | 关键决定 |
|---|---|---|
| `src/app/manifest.ts` | 清单：装到桌面时的名字、图标、窗口形态 | `display: standalone`；颜色与 `--bg #0B0B0C` 对齐；**不写 `screenshots` 与 `shortcuts`**（没有真机截图、没有真实快捷入口，不编） |
| `public/sw.js` | Service Worker：三条缓存策略 | 手写，不引 Workbox；**不拦非 GET 与跨域** |
| `src/app/offline/page.tsx` | 兜底页 | 纯服务端静态页，零 JS——SW 要能在没有网络也没有 hydration 的情况下直接吐出来 |

配套：

- `scripts/gen-icons.mjs`（`npm run icons`）用 Playwright 打开 `src/app/icon.svg` 按尺寸截图，产出 `public/icons/{icon-192,icon-512,icon-maskable-512}.png`。
  这样图标只有**一份图案来源**，不会出现"SVG 改了、PNG 还是旧的"。
- `src/components/shell/ServiceWorkerRegistrar.tsx` 挂在根布局末尾，**只在 `NODE_ENV === "production"` 注册**。

## 2. 三条缓存策略与它们对应的真实失败

```
导航请求（request.mode === "navigate"）
  网络 → 失败落缓存 → 再失败给 /offline
静态资源（/_next/static、/icons、/manifest.webmanifest）
  缓存优先 + 后台更新
其它 GET
  网络优先，成功顺手存一份
```

**为什么页面不能缓存优先**：训练日志每天都在变。缓存优先意味着用户打开看到的是上周的列表，
还会以为"记录丢了"——比打不开更糟。

**为什么静态资源可以缓存优先**：`/_next/static` 里的文件名带构建哈希，内容一变就是新地址，
不存在"旧内容顶替新内容"的问题。

**为什么不拦跨域**：Supabase 的 `/auth`、`/rest` 由 M3-4 的离线队列负责重试。
SW 也去重试会变成两套逻辑抢同一件事——这是最难查的一类 bug。同理，非 GET 一律 `return`，
写操作永远不进缓存。

## 3. 为什么开发模式不注册

开发模式下 `_next/static` 的文件名不含哈希、内容天天变，SW 缓存住就会：
改代码 → 刷新 → 还是旧的 → 以为"代码没生效"（然后再怀疑人生）。

所以注册代码外面有一道 `process.env.NODE_ENV !== "production"` 的门。
想验 PWA，必须 `npm run build && npm start`（e2e 的 webServer 就是这么起的）。

## 4. 验收读数（M4-1）

| 项目 | 结果 |
|---|---|
| `npm run verify` | exit 0，**303 单测 / 28 文件**（新增 `tests/unit/pwa.test.ts` 12 条，静态读 `sw.js` 与 `manifest.ts`，并守住「`audit:layout` 必须量 `/offline`」） |
| `npx playwright test` | **34 passed**（新增 `tests/e2e/pwa.spec.ts` 3 条：清单字段与每个图标可取、`/sw.js` 与 `/offline` 可取、`context.setOffline(true)` 后 `reload()` 仍出壳且状态行仍 `ready`） |
| `npm run build` | exit 0，首屏共享 JS **103 kB 零增幅**（SW 与清单都不进客户端包） |
| 图标 | 1349 B / 3648 B / 3402 B，图案与 `icon.svg` 一致（肉眼核对） |
| 红验证 | `PRECACHE` 去掉 `/offline`、清单去掉 maskable、非 GET 只放行 DELETE → 单测 2 failed；还原后全绿 |

## 5. 已知取舍

1. **没有跑 Lighthouse**：本机没有稳定 CLI。「可安装」的实质条件是清单合法 + SW 注册 + HTTPS（localhost 视同安全上下文），这三样都有 e2e 证据——不拿一张分数截图充数。
2. **只缓存访问过的页面**：258 页全预缓存要十几 MB，而用户日常只用其中一两页。第一次打开某页仍然需要网络。
3. **离线写操作要靠队列**：SW 不碰写请求，断网下新增/删除走 M3-4 的 `OutboxBadge` 排队，恢复联网后自动补。
4. **`/offline` 里没有"立刻重试"按钮**：离线状态下点重试也是失败，反而像坏了；文案里写清"联网后照常能看"更实在。

## 6. 断网演练暴露的两个真 bug（M4-3a）

第一次真机演练（用户在装了 PWA 的环境里断网）报了两件事：「没有出现兜底页」「断网记的笔记照常能记」。
第二件是**设计如此**（本机优先 + 断网入队，界面不拦人）；第一件是真 bug，而且往下挖还有第二个。

### 6.1 兜底页不能"顶替"，只能"重定向"

原来导航 fetch 失败时，直接 `cache.match("/")` 顶上。结果是：断网打开 `/privacy`，**页面能开、内容却是首页**。
这比"打不开"更糟——人会照着首页的导航继续点，然后不断撞墙，还以为自己进了隐私页。

改成 `Response.redirect("/offline", 302)` 之后又炸出更深的坑：
把 `/offline` 的 HTML 当作 `/privacy` 的响应时，Next 的客户端路由会按**地址栏** `/privacy` 去要 RSC 数据，
拿不到就抛错，最后被 `global-error` 边界接住，屏幕上写着「整个壳子崩了」。

所以规则是：**地址栏与内容必须一致**。没缓存过的页 → 302 到 `/offline`；
只有连 302 都做不到（`/offline` 自己也没缓存）时，才退回首页缓存。

### 6.2 兜底页的 JS chunk 也得预缓存

只 `cache.add("/offline")` 缓存 HTML 是不够的：那个页面的 chunk 名带哈希，断网时取不到，
`ChunkLoadError` 一样会被 `global-error` 接住 —— 看到还是「整个壳子崩了」。
现在 install 时会真抓一次 `/offline`，用正则把 HTML 里所有 `/_next/static/…` 引用逐个 `cache.add()`。
代价是 install 多几个请求；收益是兜底页第一次断网就能**真的**渲染出来。

### 6.3 「待同步 n」不能只读引擎状态

页头角标原来读 `getSyncStatus().pending`，而同步引擎**只在云端模式启动**。
于是「登录时入队、退出登录后」角标直接归零——队列还在，界面说没有。
现在角标直接订阅队列存储（`subscribeOutboxCount`），引擎是否在跑只影响「同步中…」这个字的显示。

### 6.4 这三条都留了守门测试

- `tests/unit/pwa.test.ts`：导航兜底必须是 `Response.redirect` 到 `/offline`，且排在「退回首页缓存」之前；install 必须把兜底页引用的 `/_next/static/…` 逐个缓存。
- `tests/unit/outbox-badge.test.ts`：队列有几条就说几条、坏 JSON 按 0 算、入队与跨标签页存储事件都会通知、取消订阅后监听器归零。
- `tests/e2e/pwa.spec.ts` 第 4 条：断网打开**没访问过**的 `/privacy` → 地址栏变成 `/offline` → 标题是「现在连不上网」。
- 红验证：把兜底改回「先给首页」、把订阅改成空操作 → 两条测试各红一次；还原后 16 条全绿。

### 6.5 离线时把 RSC 预取静音（docs/17 #23，2026-11-30）

页面里每个 `<Link>` 在空闲时都会预取目标路由的 RSC 数据。断网时这些请求只能 503/504，
控制台会刷一片红——不影响可用性，但会**淹掉真错误**：M4-3a 排查时就被它误导过一次。

修法在 `public/sw.js` 的 fetch 处理器里，位置很关键：**在「只处理 GET + 同源」之后、`request.mode === "navigate"` 之前**加一段 ⓪：

```js
if (self.navigator && self.navigator.onLine === false && request.headers.get("rsc") === "1") {
  event.respondWith(new Response(null, { status: 204 }));
  return;
}
```

- **必须 `respondWith`**：只 `return` 等于放行给浏览器，网络照发、控制台照样红——那就等于没做。
- 204 是「成功但没内容」：Next 的预取拿到它会安静放弃，不会跳到错误边界。
- 只拦 `rsc: 1` 的请求，普通导航与非 GET 完全不受影响。

守门在 `tests/unit/pwa.test.ts` 的 describe「离线时的 RSC 预取静音」：断言这条短路存在、用的是 `respondWith(...204)`、且位置早于 `navigate` 分支。`VERSION` 因此升到 `exercise-shell-v5`（再升一版才能让老用户换到新策略）。

### 6.6 兜底页的资源清单改由构建期生成（docs/17 #24，2026-12-01）

上面 6.2 那个「install 时用正则扫 `/offline` 的 HTML」有一个隐性风险：**它是在运行时猜构建产物**。
Next 哪天把 chunk 换成相对路径、或改成内联脚本，正则就静默漏缓存——症状又是「断网时整个壳子崩了」，而且只在离线时复现。

现在改成构建期算一次：

| 步骤 | 做什么 | 为什么 |
|---|---|---|
| `npm run build` | `next build && node scripts/gen-offline-assets.mjs` | 清单必须紧跟构建产物，不能手写 |
| 生成脚本 | 读 `.next/app-build-manifest.json` 里 `/offline/page` 的 chunk（App Router 的键带 `/page` 后缀），再从 `offline.html` 取 CSS | 一个来源是构建清单、一个是 HTML 里的 `<link rel=stylesheet>`；CSS 不在 app-build-manifest 里 |
| 输出 | `public/offline-assets.json`（已 gitignore） | 构建产物，不该进仓库 |
| SW install | 先 `fetch("/offline-assets.json")`，拿不到才退回旧正则 | dev 下没有这份清单，开发不至于断 |

三条纪律：

1. **任何一步拿不到东西就直接 exit 1**（`die()`），绝不写出一份空清单假装成功——空清单的后果就是白屏。
2. 守卫断言必须盯住**真正的 `fetch("/offline-assets.json")` 调用**，不能用 `toContain("/offline-assets.json")`：注释里也有这个名字，`toContain` 会被注释蒙过去（红验证时真被蒙了一次）。
3. 红验证两条：改 URL → 单测红；改错路由键 → 生成脚本 exit 1 并打印「构建清单里没有 /offline 的 chunk」。


