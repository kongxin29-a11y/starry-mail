# StarryMail

基于 Cloudflare 的一站式液态玻璃（Liquid Glass）域名邮箱平台

---

## 项目简介

只需要一个托管在 Cloudflare 的域名，就可以无限创建不同的邮箱地址。本项目部署在 Cloudflare Workers 上，无需购买独立服务器，零服务器成本即可拥有一套完整的多域名收发邮件系统。

## 功能介绍

- 💰 **零服务器成本**：部署在 Cloudflare Workers + D1 + Durable Objects 上，免费套餐即可稳定运行
- 🎨 **液态玻璃界面**：通透的 Apple Liquid Glass 桌面三栏设计，支持浅色 / 深色模式切换，本地缓存实现 0 秒秒开
- 📧 **实时收发邮件**：基于 Cloudflare Email Routing 收信，集成 **Brevo** API 发信，支持多密钥自动切换与投递状态实时回写
- ⚡ **新邮件实时自动出现**：支持实时长连接推送，打开网页后收到新邮件会自动出现在收件箱并弹出提示，无需手动点击刷新；即使网络短暂断开，恢复后也会自动同步最新邮件
- ♻️ **最近删除与恢复**：误删邮件保留在最近删除中，支持随时一键恢复或永久清理
- 🔢 **验证码识别与多语言**：自动提取邮件验证码一键复制；支持简中 / 繁中 / 英语 / 日语 / 韩语 / 德语 / 法语 / 西班牙语界面及邮件自动翻译
- 🚫 **垃圾邮件归类**：支持基于邮件头（SPF / DMARC）与规则自动识别并归类垃圾邮件
- 🛡️ **唯一管理员与 RBAC 权限**：仅允许存在唯一部署管理员账号；支持自定义身份组、邮箱数量限制、发信额度与注册邀请码
- 🤖 **Turnstile 人机验证**：支持开启 / 关闭 / 按次数规则触发三种人机验证模式，防止恶意批量注册
- 🔔 **外部推送与开放 API**：支持将新邮件转发到 Telegram 机器人或自定义 Webhook，提供开放 API 供自动化脚本调用

## 技术栈

- **运行平台**：[Cloudflare Workers](https://developers.cloudflare.com/workers/)
- **后端框架**：[Hono](https://hono.dev/)
- **前端框架**：[React](https://react.dev/) + [Vite](https://vite.dev/) + [Tailwind CSS](https://tailwindcss.com/)
- **收信 / 发信**：[Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) / [Brevo](https://www.brevo.com/)
- **数据库**：[Cloudflare D1](https://developers.cloudflare.com/d1/)（首次访问自动建表，无需手动执行 SQL）
- **实时推送**：[Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/)
- **附件存储（可选）**：[Cloudflare R2](https://developers.cloudflare.com/r2/)

---

## 详细部署教程（一步步跟着做）

### 第一步：准备账号与仓库
1. 注册 [Cloudflare](https://dash.cloudflare.com/) 账号，并将你的域名接入 Cloudflare 托管。
2. 注册 [Brevo](https://www.brevo.com/) 账号（用于发信，免费额度每天可发 300 封）。
3. 在本页面右上角点击 **Fork** 按钮，把项目复制到你自己的 GitHub 账号下（因为后面的 Cloudflare 只能读取你自己账号里的仓库）。

#### 如果没有域名，如何免费领取？
1. 先去 [DNSHE 免费域名](https://www.dnshe.com) 注册账号（[直达注册地址](https://my.dnshe.com/index.php?m=domain_hub)）。
2. 注册时填写专属邀请码：**`ZL11772BA2`**（双方都可额外增加 **1 个** 免费域名注册额度）。
3. 领到免费域名后，在 Cloudflare 首页点 **添加站点（Add a site）** 输入该域名，选择免费套餐，然后把 Cloudflare 给你的两个 NS（名称服务器）地址填回 DNSHE 的域名解析设置里，等待几分钟状态变为「有效」即可。

### 第二步：创建 D1 数据库
1. 登录 Cloudflare 控制台，左侧进入 **存储和数据库 → D1 SQL 数据库**。
2. 点击 **创建**，名称填写 `starry-mail-db`；创建成功后进入该数据库页面，在 **概述** 标签页上方就能看到一串 UUID（带复制图标），这就是 **数据库 ID**，复制备用。
   > 无需手动建表，项目内置了自动建表逻辑，首次打开网页时会自动初始化全部数据表。

### 第三步：导入 GitHub 部署 Worker
1. 在 Cloudflare 左侧进入 **Workers 和 Pages → Create → Import a repository**，选择你 Fork 的 `starry-mail` 仓库。
2. 填写基础与构建配置：
   - **项目名称**：`starry-mail`
   - **构建命令**：
     ```bash
     corepack enable && pnpm install && pnpm --filter web build && node scripts/prepare-wrangler.mjs
     ```
   - **部署命令**：
     ```bash
     npx wrangler deploy --keep-vars
     ```
   - **高级设置 → 路径（根目录）**：`apps/worker`
   - **API 令牌**：如果提示需要令牌，选择 **创建新令牌** 即可。
3. 在 **构建 → 变量和机密（Build variables）** 中添加：
   - **名称**：`D1_DATABASE_ID`
   - **值**：粘贴第二步复制的 D1 数据库 ID
4. 点击 **部署**，等待首次构建完成（约 2～3 分钟，显示「就绪」即可）。

### 第四步：配置运行时变量与密钥
进入 Worker **`starry-mail` → 设置 → 运行时变量和密钥**，依次添加：

| 名称 | 类型 | 必填 | 说明 |
| :--- | :---: | :---: | :--- |
| `DOMAINS` | 变量 | ✅ | 你的邮箱域名，多个用英文逗号分隔（如 `example.com`） |
| `ADMIN_EMAIL` | 变量 | ✅ | 唯一管理员邮箱地址（如 `admin@example.com`） |
| `ADMIN_PASSWORD` | **密钥（Secret）** | ✅ | 管理员登录密码 |
| `JWT_SECRET` | **密钥（Secret）** | ✅ | 登录签名密钥，输入一串随机长字母数字即可 |
| `SITE_NAME` | 变量 | ⭕ | 站点名称，默认 `StarryMail` |

> ⚠️ 请务必先配置好上述 4 个必填项，再去首次打开网页，这样系统会自动用你设置的 `ADMIN_EMAIL` 和 `ADMIN_PASSWORD` 创建唯一管理员账号。

### 第五步：绑定自定义域名与开启收信转发
1. **绑定访问域名**：在 `starry-mail` 顶部进入 **域 → 添加自定义域**（例如 `mail.example.com`），等待几十秒 HTTPS 证书生效。
2. **开启收信路由**：在 Cloudflare 左侧进入 **电子邮件服务 → 电子邮件路由 → 接入域名**，接入你的域名并激活 MX / DKIM 记录。
3. 进入该域名的 **路由规则 → 编辑全收（Catch-all）规则**：
   - **操作**：选择 **发送到 Worker**
   - **目标**：选择 **`starry-mail`**
   - 开启状态并保存。

### 第六步：配置 Brevo 发信（可选 Webhook）
1. 登录 Brevo → 点击右上角账号名 → **Senders, Domains & Dedicated IPs（发件人、域名和专用 IP）→ Domains（域名）→ Add a domain（添加域名）**，输入你的域名（例如 example.com）。
2. 选择 **单个 DNS 记录 → 手动添加**，页面上会给出 4 条 DNS 记录（1 条 Brevo 验证码 TXT 记录、2 条 DKIM 验证 CNAME 记录、1 条 DMARC 策略 TXT 记录）。把这 4 条记录依次复制到 Cloudflare 域名的 **DNS → 记录** 中添加保存。
   - 添加两条 CNAME 记录时，务必把 **代理状态（小云朵）关掉**，保持 **灰云 / 仅限 DNS**，否则 Brevo 无法验证通过。
3. 回到 Brevo 点击验证，看到 4 条记录全部变绿即可。
4. 进入 Brevo 的 **SMTP & API → API Keys → Generate a new API key（生成新密钥）**，权限勾选 **事务邮件：全部**（可选勾选 **账户：阅读**），生成后立刻复制以 xkeysib- 开头的密钥（只会显示这一次）。
5. 浏览器打开你绑定的访问域名（例如 https://mail.example.com），登录管理员账号 → 进入 **管理 → 系统设置 → Brevo API Key**，粘贴刚才复制的密钥并保存。
6. （可选）如果想在「已发送」列表实时看到每封邮件是否送达，可以在 Brevo 左侧进入 **Transactional → Settings → Webhooks**，添加回调地址：https://mail.example.com/api/webhooks/brevo 。

至此全部部署完成，可以正式开始收发邮件！

## 常见问题

### Q：后续想加入多个不同后缀的域名（如 `.com`、`.xyz`、`.top`）怎么办？支持吗？
**完全支持！** 只需 3 步：
1. 在 Cloudflare Worker 的 **设置 → 运行时变量和密钥** 中修改 `DOMAINS`，多个域名用英文逗号隔开（例如 `com,xyz,mail.top`）；
2. 把新增域名接入 Cloudflare 的 **电子邮件路由（Email Routing）**，并将全收规则转发到 `starry-mail` Worker；
3. 如需使用新域名对外发信，在 Brevo 后台同样添加该域名并完成 DNS 验证即可。

### Q：一定要先配环境变量再打开网页吗？
  是的。因为系统会在首次打开网页时自动建表并创建唯一的管理员账号，如果没提前配置 `ADMIN_EMAIL` 和 `ADMIN_PASSWORD`，会按默认示例值初始化。
- **Q：为什么收信不是 0 秒到达，有时要等十几秒？**
  邮件从外部邮箱发出后，需要经过对方队列和 Cloudflare Email Routing 的反垃圾扫描，通常会有 5～15 秒中转时间；一旦进入你的 Worker，网页端会自动实时弹出新邮件（无需手动刷新）。
- **Q：免费额度够用吗？**
  个人/小团队日常使用完全够用：Cloudflare 免费版每天提供 10 万次 Worker 请求，Brevo 免费版每天可发 300 封邮件。
