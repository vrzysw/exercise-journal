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
