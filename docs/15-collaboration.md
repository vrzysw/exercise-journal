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

## 2. 我这一侧的六条硬约束

1. **零占位符原则**：需要人粘贴的脚本，一律给**整段可直接运行**的版本，uuid/ref 之类由我替换成真值；
   万不得已要留占位符，必须是**裸 token**（`REPLACE_WITH_B_UUID`），绝不放在引号或花括号里。
2. **一句话一个读数**：SQL 一段只做一件事，并明确写出「预期看到什么」。
3. **先声明环境语义**：动手前说清这一步在什么环境跑（SQL Editor 自动提交 / 本地终端 / 浏览器），以及最容易错的地方。
4. **凡我能写的文件，不让人手改**：`.env.local`、迁移脚本、自检脚本都由我用写文件工具生成；
   需要人手填时，只填**一个值**，并只回报**长度与前缀**，不回报内容。
5. **密钥永不经过聊天**：名字里带 `secret`、`service_role`、`private` 的一律不截图、不粘贴、不进文档。
   `.env.local` 已被 `.gitignore` 的 `.env*.local` 命中，且 `tests/unit/secrets.test.ts` 会在 `src/` 出现这些字样时直接把提交挡下来。
6. **不假设人会"懂我的意思"**：凡是需要判断的地方（这个报错算成功还是失败），由我给出对照表，不让人猜。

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

### 4.3 要让**任意邮箱**都能收到登录链接：配自己的 SMTP

内置邮件服务只够自测（只到团队成员、每小时约 2 封）。要让测试账号、以后真实用户都能收，
得挂一个自己的发信服务。两条路，**都在 Supabase 控制台里填，密钥不经过对话**：

**A. Gmail（本地自测最快）**

1. Google 账号开两步验证 → 生成「应用专用密码」（16 位，只显示一次）；
2. Supabase → Project Settings → Authentication → **SMTP Settings**；
3. 填：Host `smtp.gmail.com`、Port `465`（SSL）、Username 你的 Gmail 全址、
   Password 那 16 位、Sender email 同一个 Gmail、Sender name 随便；
4. Save 后回 `/login` 重发。

**B. Resend（以后要上线用它）**

1. resend.com 注册 → 生成 API key（**只填进 Supabase 的 SMTP 密码框**）；
2. Supabase → SMTP Settings：Host `smtp.resend.com`、Port `465`、Username `resend`、
   Password = API key、Sender email 用你在 Resend 验证过的域名（免费版没验证域名时只能发到自己的地址）。

配好后两条都生效：`mailer_autoconfirm` 仍为 false（必须点链接才登录），限速也变成你自己服务的额度。

## 5. 这条约定以后怎么落地
- 每个里程碑的 7 段式报告里，凡涉及人操作的部分都指向本文件的对应小节；
- 新的"人要做的事"直接追加到第 4 节，旧的做完打勾保留（能看出踩过什么坑）；
- 本文件不记密钥、不记密码、不记别人的邮箱原文。
