# 性能守门（体积预算 + 运行时三项）

`docs/17` #5 的原话是「Lighthouse 报告进验收」，而它当时做不了的原因是：
**本地跑受其他进程影响，数字不稳**，前置条件是「CI 上跑，只盯 LCP/CLS/TBT 三项」。

这一步把「性能会退」变成两道会真的红的闸，但**没有把 Lighthouse 本体塞进 CI**——
理由写在 §1。

---

## 1. 为什么不用 Lighthouse 当门槛

| 原因 | 说明 |
|---|---|
| 分数会漂 | Lighthouse 的 performance 分是加权后的合成分，版本一升级基线就变；昨天 96 今天 94 并不代表代码变慢 |
| 机器敏感 | LCP/TBT 直接受 CI 机器负载影响，同一份产物能差一倍 |
| 要额外拉 Chrome | 我们的 e2e 已经有 Chromium 了，再拉一份只为跑审计，安装与缓存都变重 |

所以拆成两个互补的闸：

1. **体积预算**（确定性）：同一个构建产物，gzip 后就是同一个字节数 → `npm run check:budget`，进 CI。
2. **运行时三项**（抓塌方）：用浏览器自己的 `PerformanceObserver` 量 LCP / CLS / TBT（近似），
   放在 Playwright 里跑（我们本来就有 Chromium），门槛故意放宽。

---

## 2. 体积预算：`scripts/check-budget.mjs`

```bash
npm run build           # 必须是干净构建，见 §5 第 1 条
npm run check:budget
```

- 读数来源：`.next/app-build-manifest.json`（每条路由真正加载哪些 chunk）
  + `.next/static/chunks/*.js` 的 **gzip 后**大小。
- 「共享基线」= 每条路由都加载的那些 chunk（对应 `next build` 打印的 `shared by all`）。
- 门槛写在工作区根的 **`budgets.json`**：

```json
{ "sharedKb": 115, "routeKb": 240, "reportTop": 8 }
```

当前实测（2026-12-01）：

| 项 | 实测 | 预算 | 余量 |
|---|---|---|---|
| 共享基线 | 100.9 kB | 115 kB | 12% |
| 最大路由（`/journal/*` 各页） | 206.9 kB | 240 kB | 14% |

改 `budgets.json` 等于放宽门槛：它出现在 PR diff 里，review 时会被看见——
这比「分数掉了没人管」强。

失败时退出码 1，并逐条列出超预算的路由 / 缺失的 chunk（构建产物不完整也会失败）。

---

## 3. 运行时三项：`tests/e2e/perf.spec.ts`

三条用例（首页 / 训练记录 / 健身用餐）各量一次：

| 指标 | 怎么量 | 门槛 |
|---|---|---|
| LCP | `PerformanceObserver({ type: "largest-contentful-paint", buffered: true })` 取最大值 | < 4000 ms |
| CLS | `layout-shift`，跳过 `hadRecentInput` 后累加 | < 0.1 |
| TBT（近似） | `longtask` 每条超出 50 ms 的部分累加 | < 800 ms |

实测（本机 msedge，冷缓存）：

```
[perf] 首页      LCP  560ms · CLS 0.000 · TBT  9ms
[perf] 训练记录  LCP  108ms · CLS 0.042 · TBT  0ms
[perf] 健身用餐  LCP 1008ms · CLS 0.002 · TBT  0ms
```

**每条用例都先断言 `lcp > 0`**：量不到数（观察器没装上、页面没渲染出来）
和「性能很好」是两件事，不能混成同一个绿。这一条是专门为「观察器失效」准备的。

---

## 4. 红验证（`node .cache/m4-12-red.mjs break|restore`）

| 破坏 | 结果 |
|---|---|
| `budgets.json` 的 `sharedKb` 改成 1 | `check:budget` exit **1**，逐条列出超预算 |
| `measure()` 里让 `lcp` 恒为 0（`base - base`） | `perf.spec.ts` **3 failed**（「LCP 没测到」） |

破坏后 `tsc --noEmit` 与 `eslint .` 均干净——这是从 M4-7 / M4-8 / M3-5 学到的纪律：
**破坏点必须先能过 tsc + lint**，否则「红了」只是编译失败，什么也没证明。
（第一版破坏写成 `return { lcp: 0, cls: 0, tbt: 0 };` 就把 `perf` 变成未使用变量，
lint 直接红——当场改掉了。）

---

## 5. 三个坑

1. **预算检查必须紧跟干净构建**。`.next` 里如果留着上一次的残缺产物，
   `app-build-manifest.json` 会引用已经不存在的 chunk，脚本报「构建产物不完整」。
   本轮就踩了一次：中间态里共享基线显示 27.5 kB、路由只剩 4 条，重跑 `next build` 才恢复。
2. **PowerShell 写 JSON 会塞 BOM**（`Set-Content -Encoding utf8`）→ `JSON.parse` 报
   `Unexpected token '\ufeff'`。中文/JSON 文件一律用 write/edit 工具写。
3. **门槛别钉太紧**。TBT 在同一台机器上从 0 到 200 ms 都可能；门槛钉在 300 ms
   会得到「改一行注释就红」的假信号。宁可宽一点、只抓塌方。

---

## 6. 不做的事

- 不把 Lighthouse 面板分数当门槛（理由见 §1）；需要看细节时本地手动跑。
- 不测「首屏之外的交互性能」（打开弹窗、切标签页）——那需要一份可复现的用户操作脚本，
  当前没有稳定基线。
- 不做历史曲线归档（要存时序库）；每次只和 `budgets.json` 里的绝对值比。

## 7. 阶段三追加：外链脚本与三维模型（M5-6 / M9-10）

`scripts/check-budget.mjs` 现在多管两样东西，都是**不拦就会悄悄变胖**的：

| 预算键 | 现值 | 上限 | 说明 |
|---|---|---|---|
| `externalScriptKb` | 0 条 | 2 条 / 单条 ≤3 kB | 扫 `.next/server/app/**/*.html` 里的 `<script src="https://…">`；Sentry Loader 是目前唯一允许的外链 |
| `atlasAssetMb` | 1.53 MB | 4 MB | `public/models/muscles.glb` 的体积；超了先降 decimate 面数，别偷偷换模型 |

两条都写进同一个 `check:budget`，CI 里跟共享 JS 一起跑。为什么要管外链：第三方脚本的体积
**量不进** Next 的 chunk 报告，只会在真实用户那里变成阻塞渲染的请求；把它变成数字是唯一能让它
不进化的办法。

三维模型的预算是「下载时机」换来的：`/muscles/atlas` 首屏不请求 GLB，点开（或带 `?focus=` 深链接）
才加载，所以单页 JS 预算不把 1.53 MB 算进去，但资产上限单独守。

### 想在本地看 Lighthouse 原始报告时

CI 里不跑 Lighthouse ≠ 不能用它。想看「到底哪一项拖后腿」时：

```bash
npm run build
npx next start -p 3100            # 另开一个终端，别在 dev 上跑（dev 的指标没有意义）

npx -y lighthouse http://127.0.0.1:3100/journal/workout \
  --only-categories=performance --form-factor=mobile \
  --chrome-flags="--headless=new" --output=html --output-path=.cache/lh.html
```

注意三点：① 只当**诊断工具**看，不拿分数当门槛；② 同一份代码跑两次分数可能差 5 分以上，
比较时看具体指标的绝对值（LCP 多少 ms），别看总分；③ 报告里的「opportunities」比分数有用得多。

