/**
 * Service Worker（M4-1）——手写，不引 Workbox。
 *
 * 三条策略，各自对应一种真实的失败：
 * 1. **页面（导航请求）**：网络优先，失败落缓存，再失败给 `/offline`。
 *    为什么不缓存优先：训练日志是活的，用户最烦"看到上周的列表还以为是最新的"。
 * 2. **静态资源**（`/_next/static`、`/icons`、清单）：缓存优先 + 后台更新。
 *    这些文件名带哈希，内容一变就是新 URL，缓存优先没有陈旧风险。
 * 3. **其它 GET**：网络优先，成功就顺手存一份。
 *
 * 明确不碰的东西：
 * - 非 GET 请求（写操作绝不能进缓存）；
 * - 跨域请求（Supabase 的 `/auth`、`/rest` 一律不拦——我们自己写的离线队列负责那一段，
 *   让 SW 也去管会变成两套重试逻辑打架）。
 */

/**
 * 版本号：**改了 SW 的行为就升这个字**。
 * 不升，装过的浏览器不会重新安装 SW（脚本字节没变），
 * 新逻辑永远到不了老用户手里。v4 = 2026-11-29 自动刷新（配合 ServiceWorkerRegistrar 的 controllerchange）。
 */
const VERSION = "exercise-shell-v6";
// 清单里声明了三个图标，就缓存三个：装到桌面那一刻常常是弱网，
// 少缓存一个 maskable 就等于让安装流程多一次网络往返（甚至失败）。
const PRECACHE = [
  "/",
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  // docs/17 #10：装到桌面之后在地铁里第一次打开**应该能看见内容**，而不是一张离线页。
  // 缓存四个主入口的 HTML（不是全站 265 页——那会让首次安装多下几 MB，
  // 而「打开就看到东西」这件事，四个入口已经够了）。谁点进更深的页，第①段会顺手存。
  "/muscles",
  "/exercises",
  "/nutrition",
  "/journal",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      // 一条失败不拖垮整个安装：清单或某个图标缺失时，壳仍然可用
      await Promise.all(
        PRECACHE.map((url) =>
          cache.add(url).catch((error) => {
            console.warn("[sw] 预缓存失败：", url, error && error.message);
          }),
        ),
      );
      // `/offline` 不能只缓存 HTML，还要缓存它自己引用的 JS/CSS chunk。
      // 踩过的坑：只存 HTML 时，断网打开兜底页会 ChunkLoadError，
      // 被 global-error 边界接住，最后显示「整个壳子崩了」——比不兜底还糟。
      //
      // 清单从哪来（docs/17 #24）：构建期由 `scripts/gen-offline-assets.mjs` 算好，
      // 写成 `/offline-assets.json`。**不在运行时用正则扫 HTML**——Next 哪天换成
      // 相对路径或内联 chunk，正则就静默漏缓存，症状又是「整个壳子崩了」。
      // dev 下没有这份清单（它是构建产物），此时退回旧的正则路径，开发不至于断。
      try {
        let assets = null;
        try {
          const listed = await fetch("/offline-assets.json", { cache: "reload" });
          if (listed.ok) {
            const body = await listed.json();
            if (Array.isArray(body?.assets) && body.assets.length > 0) assets = body.assets;
          }
        } catch {
          assets = null;
        }

        const response = await fetch("/offline", { cache: "reload" });
        if (response.ok) {
          const html = assets === null ? await response.clone().text() : "";
          await cache.put("/offline", response);

          const set = new Set(assets ?? []);
          for (const match of html.matchAll(/\/_next\/static\/[^"'\\\s>]+/g)) {
            set.add(match[0]);
          }
          if (set.size === 0) console.warn("[sw] 兜底页一个资源都没认出来——断网时可能白屏");

          await Promise.all(
            [...set].map((asset) =>
              cache.add(asset).catch((error) => {
                console.warn("[sw] 兜底页资源没缓存上：", asset, error && error.message);
              }),
            ),
          );
        }
      } catch (error) {
        console.warn("[sw] 兜底页预缓存失败：", error && error.message);
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

function isStatic(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // ⓪ RSC 预取静音（docs/17 #23）：
  // Next 的 `<Link>` 会在空闲时预取下一跳的 RSC 数据。断网时这些请求必然失败，
  // 控制台会刷一片 504/ERR_INTERNET_DISCONNECTED，把真正的错误埋掉。
  // 这种情况没有任何用户可见的后果（真点进去时导航请求会走 ① 的兜底），
  // 所以直接回 204 —— 预取安静地失败，控制台干净。
  if (self.navigator && self.navigator.onLine === false && request.headers.get("rsc") === "1") {
    // 必须 respondWith，不能只是 return —— 直接 return 等于交给浏览器去发，
    // 依旧会打网络、依旧刷控制台错误（那就等于没做）。
    event.respondWith(new Response(null, { status: 204 }));
    return;
  }

  // ① 页面：网络优先
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request);
          const cache = await caches.open(VERSION);
          cache.put(request, fresh.clone());
          return fresh;
        } catch (error) {
          const cache = await caches.open(VERSION);
          // 顺序很重要，而且这里是「重定向」不是「顶替」：
          // ① 这一页自己缓存过 → 直接用（内容与地址栏一致）；
          // ② 没缓存过 → 302 到 `/offline`。**不能**把 `/offline` 的 HTML 直接当作 /privacy 的响应：
          //    Next 的客户端路由会按地址栏 /privacy 去要 RSC 数据，拿不到就抛错，最后看到的是「整个壳子崩了」——
          //    也就是说，顶替只能换来"看起来好像打开了"；
          // ③ 连重定向都没有可用壳时，才退回首页缓存；
          // ④ 全都没有 → 503 纯文本（至少说人话）。
          const own = await cache.match(request);
          if (own) return own;
          if (request.url !== new URL("/offline", self.location.origin).toString()) {
            return Response.redirect(new URL("/offline", self.location.origin).toString(), 302);
          }
          const shell = await cache.match("/");
          if (shell) return shell;
          return new Response("离线，而且没有缓存过这一页。", {
            status: 503,
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  // ② 静态资源：缓存优先 + 后台更新
  if (isStatic(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(VERSION);
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((response) => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => null);
        return cached || (await network) || new Response("", { status: 504 });
      })(),
    );
    return;
  }

  // ③ 其它：网络优先，成功才存
  event.respondWith(
    (async () => {
      try {
        const fresh = await fetch(request);
        if (fresh.ok) {
          const cache = await caches.open(VERSION);
          cache.put(request, fresh.clone());
        }
        return fresh;
      } catch (error) {
        const cache = await caches.open(VERSION);
        const cached = await cache.match(request);
        return cached || new Response("", { status: 504 });
      }
    })(),
  );
});
