# 部署（M4-4）

> 目标：把 `D:\exercise` 这一份代码变成「别人打开一个网址就能用」。
> 本文只写**能照做**的步骤，每一步都配一句"怎么确认它成了"。

## 0. 两种形态，先选一个

| 形态 | 适合 | 代价 |
|---|---|---|
| **Vercel 托管**（推荐） | 个人/小团队、想省运维 | 免费版有额度与休眠；日志在控制台看 |
| 自托管 Node | 内网、数据不出境 | 要自己管进程、HTTPS、更新 |

两条路都要求同一个东西：**一个 https 域名**。PWA（Service Worker）只在 HTTPS 或 localhost 下生效，`http://` 的公网地址装不了。

## 1. 前置清单（缺一项就走不下去）

| 项 | 谁来做 | 怎么确认 |
|---|---|---|
| GitHub 仓库 | 你（我推不上去，没有你的凭据） | 仓库页能打开、代码在里面 |
| Supabase 项目 | 已建好（ref `tjjlisbiqlfgiaxchsqn`） | `https://<ref>.supabase.co/auth/v1/health` 返回 200 |
| 数据库已迁移 | 已跑过（见 [docs/14-backend.md](14-backend.md)） | 7 张表 + 28 条策略 |
| 两个环境变量 | 部署平台里配 | 见下表 |

## 2. 环境变量（只认这三个名字）

| 变量 | 必需 | 值从哪来 | 注意 |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase → Project Settings → API | 形如 `https://<ref>.supabase.co`，**不要带斜杠结尾** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | 同上（publishable key） | 会打进浏览器包，这是设计如此——它只能干 RLS 允许的事 |
| `SUPABASE_SERVICE_ROLE_KEY` | ❌ 本项目不需要 | — | **绝不配到任何地方**。它绕过 RLS；泄露一次就得轮换（见 docs/14 §6.1） |

`.env.local` 里的值**不要**粘进聊天、截图或 issue。仓库里 `.gitignore` 已有 `.env*.local`，可以用这条确认：

```bash
git check-ignore -v .env.local   # 期望输出 .gitignore:24:.env*.local
```

## 3. 步骤 A：把代码推到 GitHub

1. GitHub 新建一个**空**仓库（不要勾 README / .gitignore，避免首推冲突）。
2. 在项目根目录执行（把 `<你的账号>/<仓库名>` 换成实际的）：

```bash
git remote add origin https://github.com/<你的账号>/<仓库名>.git
git branch -M main
git push -u origin main --dry-run   # 先演练：确认没有 .env.local 出现在推送列表
git push -u origin main
```

3. **确认它成了**：仓库页能看到 `src/`、`docs/`、`supabase/`；**看不到** `.env.local`。

> 如果 `--dry-run` 的输出里出现了 `.env.local`，**停下**，先 `git rm --cached .env.local` 再推。

### 3.1 国内网络的坑（2026-11-28 实测）

本机 `github.com` 的 DNS 被污染（解析到 `20.247.166.64` 这类假地址），直连表现为：

- `git push` 报 `Recv failure: Connection was reset` 或 `Failed to connect to github.com:443 after 21 s`；
- 但 `https://api.github.com` 是通的，`ssh.github.com:443` 也能握手 —— 所以**不是封 IP**。

三个可行修法（按省事程度排序）：

1. **用本地代理**（当时机器上 Clash Verge 的混合端口是 `7897`）：
   ```bash
   git config --global http.proxy  http://127.0.0.1:7897
   git config --global https.proxy http://127.0.0.1:7897
   ```
   注意 git 读的是自己的 `http.proxy`，**不读 Windows 的"系统代理"**，所以系统代理开着也可能照样失败。
2. 改 `C:\Windows\System32\drivers\etc\hosts`（需要管理员）加一行 `20.205.243.166 github.com`；注意这个 IP 会变。
3. 走 SSH over 443（`ssh.github.com:443` 实测可握手）：需要 `ssh-keygen` 生成密钥并在 GitHub 网页注册，网页本身同样依赖上面两条之一。

推送成功后可以用这条核对：`git ls-remote origin -h refs/heads/main`，输出应等于 `git rev-parse HEAD`。

### 3.2 部署侧：`NEXT_PUBLIC_*` 在 Vercel 上没被内联怎么办（2026-11-29 实测）

现象：控制台里两个变量都配成了 `Config` / `Production`，Redeploy 也 `Ready`，但线上 `/login` 仍显示「还没配置 Supabase」。

诊断（不用登录 Vercel，直接看线上产物）：

```bash
# 1. 抓首页 HTML，拿到 /login 的 chunk 文件名
curl -sS -x http://127.0.0.1:7897 https://<域名>/login | grep -o '/_next/static/chunks/app/login/page-[a-z0-9]*\.js'
# 2. 看这个 chunk 里变量是字面量还是运行时查表
curl -sS -x http://127.0.0.1:7897 https://<域名>/_next/static/chunks/app/login/page-XXXX.js | grep -o 'sb_publishable_[A-Za-z0-9_-]\{6\}'
```

| chunk 里的形态 | 含义 |
|---|---|
| `let a = "https://xxx.supabase.co"` | 已内联 ✅ |
| `r=(null!=(i=l.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?i:"")` | **没有内联** ❌ 浏览器读不到，`hasSupabaseEnv()` 恒为 false |

当时的实况：URL 内联了、ANON KEY 没内联（同一个文件里两种形态并存），所以线上一直是「本机模式」。换类型、补存、清缓存 Redeploy 都没改善。

兜底办法（本项目采用）：把两个**公开值**写进 `next.config.mjs` 的 `env` 字段——

```js
env: {
  NEXT_PUBLIC_SUPABASE_URL: "https://<ref>.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_…",
}
```

理由：这两个值**本来就要进浏览器**（URL 谁都能看，publishable key 的权限由 RLS 兜底），部署后的 JS 包里本来就有字面量，写进仓库不构成新暴露。`next.config.mjs` 的 `env` 是确定性内联，不依赖控制台的 Secret/Config 类型。代价：轮换 key 时要改代码（而不是只改控制台）。

**这条只适用于 publishable 级别。** `sb_secret_…` / service_role 永远不进 `next.config.mjs`、不进任何仓库文件。

部署后验收（两条都要中）：chunk 哈希变了 + chunk 里出现 `sb_publishable_` 字面量 + `/login` HTML 里没有 `data-login-unconfigured`。

## 4. 步骤 B：Vercel 导入

1. <https://vercel.com/new> → 选刚推上去的仓库 → Import。
2. Framework 会自动识别为 **Next.js**，构建命令 `npm run build`、输出 `.next`（默认值就对）。
3. Node 版本选 **20.x 或更高**（Supabase SDK 需要 fetch / TextEncoder）。
4. **Environment Variables** 里填 §2 的前两个变量（Production + Preview 都填）。若控制台写法不生效（见 §3.2），改由 `next.config.mjs` 的 `env` 提供。
5. Deploy。
6. **确认它成了**：部署成功页给出一个 `https://<项目名>.vercel.app`，打开首页能看到「先读懂身体，再动。」

## 5. 步骤 C：把 Supabase 的回调地址换成正式域名

登录用的是邮箱魔法链接，链接里的 `redirect_to` 必须是 Supabase 认识的地址，否则用户点开会被拒。

Supabase → Authentication → **URL Configuration**：

| 字段 | 值 |
|---|---|
| Site URL | `https://<项目名>.vercel.app` |
| Redirect URLs | `https://<项目名>.vercel.app/**`（保留现有的 `http://localhost:3000/**` 与 `http://127.0.0.1:3000/**`） |

> 本地开发靠 localhost 那两条，别删；删了本地就登不进去。

**确认它成了**：在正式域名打开 `/login` → 填邮箱 → 收信 → 点链接 → 回到站内且页头显示你的邮箱。

## 6. 步骤 D：部署后验收（7 条，一条条打勾）

| # | 检查 | 期望 |
|---|---|---|
| 1 | 打开首页 | 200，标题「先读懂身体，再动。」 |
| 2 | `/manifest.webmanifest` | 200，`name` = `EXERCISE · 健身知识库` |
| 3 | `/sw.js` | 200，`Content-Type` 含 javascript |
| 4 | 浏览器 DevTools → Application → Service Workers | 有 `exercise-shell-vN` 处于 activated |
| 5 | `/login` 发一封 | 收得到信，链接能回到站内 |
| 6 | 登录后记一笔 → 刷新 | 记录还在；Supabase 表 `workouts` 里能看到这一行 |
| 7 | DevTools → Network → Offline → 打开一个没访问过的页 | 跳 `/offline`，标题「现在连不上网」 |

第 6 条是**云端链路**唯一可信的证明：本地 localStorage 也能"记录还在"，但那不代表写进了云端。

## 7. 回滚

- **整个版本回滚**：Vercel → Deployments → 目标部署 → ⋯ → *Promote to Production*（秒级，不需要重跑构建）。
- **只回滚数据库结构**：本项目迁移是幂等的 `create table if not exists`；真要撤，按 `docs/14-backend.md` 的 §3 表清单逐表 `drop`——**先导出数据**。

## 8. 已知限制（部署后仍然存在）

1. **Supabase 免费版会休眠**：闲置一段时间后第一个请求会慢几秒（冷启动），不是 bug。
2. **没有自动备份**：云端数据靠你手动在 `/journal/data` 导出 JSON。见 [docs/17-backlog.md](17-backlog.md) #9。
3. **CI 未建**：`precommit` 只在本地跑。等仓库推上去再加 GitHub Actions（#27）。
4. **Service Worker 只在生产构建注册**：`npm run dev` 下没有离线能力，这是故意的（见 docs/16 §3）。
5. **自定义域名、多环境（staging）未做**：见 docs/17 #28。
