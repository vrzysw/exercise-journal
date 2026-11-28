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

const VERSION = "exercise-shell-v1";
// 清单里声明了三个图标，就缓存三个：装到桌面那一刻常常是弱网，
// 少缓存一个 maskable 就等于让安装流程多一次网络往返（甚至失败）。
const PRECACHE = [
  "/",
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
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
          const cached = (await cache.match(request)) || (await cache.match("/"));
          if (cached) return cached;
          const offline = await cache.match("/offline");
          if (offline) return offline;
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
