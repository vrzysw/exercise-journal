# 需要人来做的事 + 协作约定

> 这份文档解决一个具体问题：**绝大多数错误不是"人不小心"，而是"我给的东西没法照做"**。
> 从 M3 开始，凡是只有人（有账号、有邮箱、能点控制台）才能完成的操作，都按这里的方式交付。

## 1. 为什么会有这份文档

M0–M2 阶段是我一个人写代码，出错几乎都出在我自己这边（中文文件被 pwsh 写坏 ×3、红验证脚本自己编译不过、
hydration 竞态、截图定位）。从 M3-2 开始需要人在 Supabase 控制台操作，一周内接连出现：

| 现象 | 真实原因 | 归属 |
|---|---|---|
| 「都弄好了」但 `.env.local` 还是占位符 | 我给的是带 `<>` 的占位符文件，没说"填完怎么自证" | 我（占位符设计含糊） |
| `ERROR: 42601: trailing junk after numeric literal` | 脚本写成 `auth.uid(uuid)`——`auth.uid()` 不接受参数 | 我（脚本没写清身份来源） |
| `ERROR: 42P01: relation "_rls_check" does not exist` | 用了 `on commit drop` 的临时表，而 SQL Editor 是自动提交 | 我（不知道执行环境语义） |
| `ERROR: 22P02: invalid input syntax for type uuid: "{{…}}"` | 占位符 `{{UUID_B}}` 把花括号留在字符串里 | 我（占位符形式太绕） |
| 双账号自检缺 `b_sees` 读数 | 一段脚本塞了多条语句，界面只显示最后一条 | 我（交付形式错） |
| secret key 被贴进聊天 | 我在需要 key 时没有第一时间强调"secret 连截图都别截" | 我（提醒太晚） |

**结论**：外部介入后故障确实变多，但根因大半在交付方式。这份文档就是交付方式的固定条款。

## 2. 我这一侧的七条硬约束

1. **零占位符原则**：需要人粘贴的脚本，一律给**整段可直接运行**的版本，uuid/ref 之类由我替换成真值；
   万不得已要留占位符，必须是**裸 token**（`REPLACE_WITH_B_UUID`），绝不放在引号或花括号里。
2. **一句话一个读数**：SQL 一段只做一件事，并明确写出「预期看到什么」。
3. **先声明环境语义**：动手前说清这一步在什么环境跑（SQL Editor 自动提交 / 本地终端 / 浏览器），以及最容易错的地方。
4. **凡我能写的文件，不让人手改**：`.env.local`、迁移脚本、自检脚本都由我用写文件工具生成；
   需要人手填时，只填**一个值**，并只回报**长度与前缀**，不回报内容。
5. **密钥永不经过聊天**：名字里带 `secret`、`service_role`、`private` 的一律不截图、不粘贴、不进文档。
   `.env.local` 已被 `.gitignore` 的 `.env*.local` 命中，且 `tests/unit/secrets.test.ts` 会在 `src/` 出现这些字样时直接把提交挡下来。
6. **不假设人会"懂我的意思"**：凡是需要判断的地方（这个报错算成功还是失败），由我给出对照表，不让人猜。
7. **「想做但做不了」必须记账**：任何功能因为缺前置条件（法务主体、CI、后台任务、真机会话…）而暂时不做时，
   一律写进 `docs/17-backlog.md`，写清缺什么、前置到齐后怎么补——不许在报告里说一句「先不做」就消失。
   每次里程碑收尾都要把这张表过一遍。

## 3. 人这一侧只需要三类动作

1. **粘贴一段我给的东西，回贴输出**（脚本、命令）；
2. **在控制台点 3–5 个按钮**（给准确的点击路径，不给"你去设置里找找"）；
3. **贴回报错原文**——要含 `ERROR:` 那一行，不要只说"报错了"。

以及两条禁止：

- **不要自行修改我给的脚本**（改一个字符就可能变成另一个错误，排查成本翻倍）；
- **不要把 key / 密码贴进聊天**（已经发生过一次，已撤销）。

## 4. 当前这一轮需要人做的事（M3-3 登录）

### 4.1 配回调地址

Supabase 控制台 → 左侧最下面齿轮 **Project Settings** → 左侧栏 **Authentication** → 页面上滚到 **URL Configuration**：

| 字段 | 填什么 |
|---|---|
| **Site URL** | `http://localhost:3000` |
| **Redirect URLs**（点 Add URL 两次） | `http://localhost:3000/**` 和 `http://127.0.0.1:3000/**` |

> 为什么两个都要：浏览器里 `localhost` 和 `127.0.0.1` 是两个不同的站点，只配一个时另一个会报
> `redirect_uri not allowed`。`/**` 表示允许任意子路径（`/auth/callback` 就在里面）。
>
> 新版界面里这块可能在 **Authentication → Sign In / Providers** 页面底部，或者在 **Authentication → URL Configuration** 独立页；
> 找不到就搜索框输入 `URL Configuration`，或直接开
> `https://supabase.com/dashboard/project/tjjlisbiqlfgiaxchsqn/auth/url-configuration`。

### 4.2 收信测试

1. `npm run dev`，打开 `http://localhost:3000/login`；
2. 填邮箱 → 点「发登录链接」；
3. 收件箱里找发件人 `noreply@mail.app.supabase.io`（**内置邮件服务常被判进垃圾箱**）；
4. 点链接 → 应该回到 `/journal` 且处于登录状态。

预期失败与含义：

| 现象 | 含义 | 处理 |
|---|---|---|
| 页面立刻显示「还没配置 Supabase」 | `.env.local` 没读到（改完要重启 dev） | 重启 `npm run dev` |
| `redirect_uri not allowed` | 4.1 没配或配错 | 回 4.1 重配 |
| 邮件一直不来 | 内置 SMTP 的两条硬限制：①**只发给组织成员（Team）的邮箱**，控制台里 Authentication → Users 建的账号不算成员 ②每小时约 2 封 | 用**项目所有者邮箱**重试一次；或按 §4.3 配自己的 SMTP |
| 邮件一直不来，而且填的是 `@example.com` | `example.com` 是**保留域名**（RFC 2606），世界上没有任何收件箱在它后面——RLS 自检账号（`rls-a@example.com`）只用来验证权限，**不能用来登录** | 换真实邮箱，或按 §4.3 配 SMTP |
| 链接点开回 `/login?error=…` | 换会话失败，把 `error=` 后面的原文贴我 | 我看 error 码定位 |

### 4.3 照做清单：让任意邮箱都能收到登录链接（配自己的 SMTP）

> 内置邮件服务只够自测（只到团队成员、每小时约 2 封、且静默丢弃）。
> 要真正能登录，得挂一个自己的发信服务。**推荐先配 QQ 邮箱**（国内送达率最高），Gmail 作为备选。
> 全程在 Supabase 控制台里填，**授权码/密码不进对话、不进 `.env.local`、不截图**。

#### 第 0 步：先确认地址本身没写错（这一步最容易翻车）

- [ ] 域名是 `qq.com` 而不是 `qq,com`（**逗号**会被 Supabase 判成非法地址，返回 400）
- [ ] `@` 两边都完整：`1502673072@qq.com`，不是 `1502673072qq.com`
- [ ] 用手机或网页版邮箱**自己先发一封给自己**能收到——证明这个邮箱真的能用

> 2026-11-27 的两次失败就出在这一步：一次写成了 `qq,com`（逗号），一次少了 `@`。
> 两次请求都发出去了，但没有任何收件箱能收到——这不是 SMTP 的锅。

#### 第 1 步：拿 QQ 邮箱的 SMTP 授权码

- [ ] 电脑浏览器登录 QQ 邮箱 → 右上 **设置** → **账户**
- [ ] 找到「POP3/IMAP/SMTP/Exchange/CardDAV/CalDAV 服务」→ 开启 **POP3/SMTP 服务**
- [ ] 按提示验证（短信/密保），拿到一串 **16 位授权码**（只显示一次；丢了就重新生成）
- [ ] 把授权码先存在自己电脑的记事本里（不要发给我，也不要放进仓库）

#### 第 2 步：填进 Supabase

- [ ] Supabase 控制台 → 左下齿轮 **Project Settings** → 左侧 **Authentication** → **SMTP Settings**（有的版本在 Authentication → Emails → SMTP）
- [ ] 打开「Enable custom SMTP」
- [ ] 逐项填：

  | 字段 | 值 |
  |---|---|
  | Host | `smtp.qq.com` |
  | Port | `465` |
  | Username | 你的 QQ 邮箱全址（`…@qq.com`） |
  | Password | 上一步那 16 位授权码 |
  | Sender email | 同一个 QQ 邮箱 |
  | Sender name | `EXERCISE`（随意） |

- [ ] 点 **Save**（有的版本还要点一次「Send test email」——建议先发给自己确认）

#### 第 3 步：自证（三样读数，缺一不算过）

- [ ] `npm run dev` → 打开 `http://localhost:3000/login` → 填**同一个 QQ 邮箱** → 点「发登录链接」
- [ ] 页面显示「邮件已发出，去收件箱点那个链接」→ 记下这分钟
- [ ] 控制台 **Logs → Auth Logs** 里那一分钟有 `POST /auth/v1/otp → 200`（没有 4xx）
- [ ] 收件箱收到发件人为你 QQ 邮箱（不再是 `noreply@mail.app.supabase.io`）的链接
- [ ] 点开链接 → 落在 `/journal`，右上出现登录态

#### 备选 A：Gmail（QQ 授权码拿不到时用）

- [ ] Google 账号开两步验证 → 生成「应用专用密码」（16 位）
- [ ] Supabase 同一页：Host `smtp.gmail.com`、Port `465`、Username 你的 Gmail 全址、Password 那 16 位、Sender 同一个 Gmail
- [ ] Save → 回到第 3 步自证

#### 备选 B：Resend（以后真上线用它）

- [ ] resend.com 注册 → 生成 API key（**只填进 Supabase 的 SMTP 密码框**）
- [ ] Host `smtp.resend.com`、Port `465`、Username `resend`、Password = API key、Sender 用验证过的域名

> 无论配哪条：`mailer_autoconfirm` 保持 false（必须点链接才登录），限速变成你自己服务的额度。
> 配好之前不影响开发——本机模式照常能用，M3-3 的适配器接线也不需要邮箱。

### 4.4 照做清单：断网演练（把 M3-4 从 `[~]` 变 ✅）

> 为什么需要你：这一步要**真的拔网**。我能在自动化里模拟 `setOffline(true)`（M4-1 的 e2e 就是这么做的），
> 但"关掉 Wi-Fi、手机切飞行模式"这种真断网下的队列行为，只有你的机器能证明。
> 全程约 3 分钟，不需要改任何代码。

1. **登录**：`npm run build && npm start`，打开 `http://localhost:3000/login`，填邮箱 → 点邮件里的链接 → 页头右上出现你的邮箱（这一行就是「云端模式」）。
2. **断开网络**：关掉 Wi-Fi（或拔网线）。刷新页面 → 应看到离线兜底页（**不是**浏览器的恐龙页），标题「现在连不上网」。
3. **断网写两条**：回到 `/journal/new` 记一笔（比如「断网测试」），再回 `/journal` 删掉任意一条旧记录。
   期望：两件都"看起来成功了"，页头出现**未同步角标**（橙色小圆点/数字）。
4. **恢复网络**：重新连上 Wi-Fi，等 10–30 秒（或点角标进 `/journal/data` 点「立即重试」）。
   期望：角标清零；`/journal` 里两条改动都在；`/journal/data` 的「待同步」变成 0。
5. **回读三行**（贴给我就够）：
   - 第 2 步：兜底页的标题是什么？
   - 第 3 步：角标显示的数字是几？
   - 第 4 步：最终角标是 0 吗？两条改动还在吗？

- [ ] 第 1 步：页头出现邮箱
- [ ] 第 2 步：断网刷新出兜底页
- [ ] 第 3 步：写/删各一次，角标出现
- [ ] 第 4 步：恢复联网后角标清零、改动仍在

### 4.5 照做清单：存一次登录态给 e2e 用（可选，10 分钟一次、管几周）

> 为什么需要你：云端模式的自动化用例要一条**真会话**，而生成登录链接需要 `service_role`——
> 那与本项目「secret 永不见」的纪律冲突（§2 第五条）。所以改成「你登录一次、我把浏览器状态存下来」。
> **不跑也不影响任何事**：`tests/e2e/cloud.spec.ts` 会因为缺状态文件自动 skip，不会假装通过。

1. 开一个终端跑 `npm run dev`（或 `npm run build && npm start`），让 `http://localhost:3000` 能打开。
2. 另开一个终端：
   ```powershell
   cd D:\exercise
   $env:CLOUD_E2E_BASE='http://localhost:3000'
   npm run auth:state
   ```
   会弹一个有头浏览器停在 `/login`。
3. 在那个窗口里填邮箱 → 等邮件 → 点链接 → **页头右上出现你的邮箱**（这就是登录成功的标志）。
   脚本会自动发现它、存下状态、关掉窗口，并打印 `✓ 已保存登录态：tests/e2e/.auth/state.json`。
4. 之后要跑云端用例：
   ```powershell
   $env:CLOUD_E2E_BASE='http://localhost:3000'
   npm run test:e2e:cloud
   ```
   它先跑一次**登录态自检**（`npm run check:auth`）：拿 `refresh_token` 换一次新 token，换得到就打印
   `✓ 会话可用（已换到新 token）` 再进 Playwright；换不到就直接明说「会话已失效，重跑 `npm run auth:state`」并停住——
   不会让你对着一堆「怎么读不到云端数据」的红去猜。判定表见 `docs/14` §10。
   用例做四件事：页头是云端模式 → 记一笔 42 kg → 刷新后还在（证明数据在云端）→ 删掉并看到撤销条。

- [ ] 第 3 步：看到 `✓ 已保存登录态`
- [ ] 第 4 步：`npm run test:e2e:cloud` 先打印 `✓ 会话可用`，然后 2 passed（不是 skipped）

> 两点要记住：① `localhost` 与 `127.0.0.1` 是两个不同站点，**存与跑必须用同一个 origin**；
> ② `tests/e2e/.auth/` 里是真实会话，已在 `.gitignore` 里，别手动复制进仓库。

### 4.6 照做清单：阶段三的云端与压测（2026-12 收尾）

三件事，按顺序做：

1. **执行迁移与函数**（一次）：
   Supabase SQL Editor 里贴 `supabase/apply-phase3.sql` 全文 → Run（应显示 `Success. No rows returned`）；
   再贴 `supabase/verify-phase3.sql`，应看到 5 个函数（`save_workout` / `save_routine` / `clear_journal` /
   `exercise_records` / `exercise_summary`）和 `workout_sets` 上 2 条索引（含 `workout_sets_owner_exercise_idx`）。
   - [ ] 函数 5 条、索引 2 条都对得上
2. **压测账号凭据**（只写本机文件）：
   Supabase SQL Editor 给压测账号设口令 →
   ```sql
   create extension if not exists pgcrypto with schema extensions;
   update auth.users
   set encrypted_password = extensions.crypt('换成口令', extensions.gen_salt('bf'))
   where email = '压测账号邮箱';
   ```
   然后在仓库根目录 `npm run bench:password`（隐藏输入，写回 `.env.bench.local` 并立即验登录）。
   - [ ] 看到 `✓ 登录验证通过`
3. **跑一轮压测**（可选，10 分钟）：
   ```powershell
   npm run bench:seed -- --count 1000 --yes
   npm run bench:load -- --scenarios S1,S2,S3,S4,S5,S8 --concurrency 1,10 --duration 10
   npm run bench:load -- --scenarios S6,S7 --concurrency 1,10 --duration 10 --write
   npm run bench:clean -- --yes
   ```
 读数会落到仓库根 `bench-*.json`（已 gitignore）；对照 [docs/30](30-bench.md) 的表看是否同量级。

> 这三件事 **不做也不会让应用坏**：登录、离线队列、3D、诊断页都已能在本机跑；
> 它们只影响「云端聚合读/写 RPC 是否走新函数」与「压测读数能否复现」。

### 4.7 照做清单：3D 与诊断页的本地验收（5 分钟）

1. `npm run dev` → `/muscles/atlas` → 搜「背阔」或点部位 chip → 三维台应在首屏下方，
   点开后单块/整组高亮；WebGL 不可用时应显示「没有可用的 WebGL」而不是白屏。
2. `/diagnostics` → 翻两页再回来，聚合表仍有读数（sessionStorage 跨页）；点「导出」下载 JSON。
3. 断网后记一笔：页头出现「待同步 1 条」，联网后自动清零（失败箱在 `/journal/data`）。

## 5. 这条约定以后怎么落地
- 每个里程碑的 7 段式报告里，凡涉及人操作的部分都指向本文件的对应小节；
- 新的"人要做的事"直接追加到第 4 节，旧的做完打勾保留（能看出踩过什么坑）；
- 本文件不记密钥、不记密码、不记别人的邮箱原文。
