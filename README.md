<div align="center">

# StarryMail

![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?style=flat&logo=cloudflare&logoColor=white)
![Release](https://img.shields.io/badge/release-v1.3.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

**简体中文** | [English](./README.en.md)

基于 **Cloudflare 全栈无服务器架构** 构建的一站式 **Apple Liquid Glass（液态玻璃）** 多域名邮箱平台。  
只需一个托管在 Cloudflare 的域名，即可零独立服务器成本搭建具备实时推送、验证码自动识别、R2 大附件流式存储、RBAC 权限分组、全站 8 语言即时切换与跨标签页同步、双语翻译、分布式边缘限流、D1 静态加密及实时安全审计日志的完整邮件工作台。

</div>

---

## 核心亮点

- **零独立服务器成本**：完全运行于 Cloudflare Workers + D1 + Durable Objects + Email Routing 之上，内置首次访问自动建表逻辑（`ensureSchema` / `ensureSeeded`），无需手动导入 SQL。
- **纯正 Liquid Glass 桌面三栏工作台与自研表单控件**：
  - 浅色通透冰银玻璃与深色静谧极光暗夜自由切换，支持跨浏览器标签页语言与深浅色同步。
  - **全套自定义 Liquid Glass 表单组件**：彻底替换浏览器原生弹窗与表单控件（自定义下拉选择 `GlassSelect`、支持直接输入与滚轮速选年月的日历选择 `GlassDatePicker`、支持退格清空的数字步进器 `GlassNumberInput`、滑块 `GlassRangeSlider`、复选框 `GlassCheckbox`、带右下角斜纹拖拽缩放手柄的文本框 `GlassTextarea` 及毛玻璃弹窗 `GlassDialog`）。
  - **0ms 瞬时造号与自适应阅读视窗**：输入前缀回车或点击闪电图标，前端即时生成地址、写入身份池并自动复制剪贴板，支持标签分组、颜色徽章、置顶排序、暂停收信与批量删除；邮件精读页支持离线安全测高自动展开全内容与右下角手动拖拽缩放。
  - 支持响应式移动端 375px 抽屉导航与 PWA 安装。
- **全能收发信与附件引擎**：
  - **收信**：通过 Cloudflare Email Routing Catch-All + `postal-mime` 原生解析 MIME 邮件正文、HTML、内联资源与附件，支持站内用户间零额度直投及自定义规则过滤。
  - **发信**：集成 **Brevo Transactional API**（支持多 API Key 自动故障切换、并发检测额度与套餐）并内置 **Resend 备用发信通道**与 Resend Webhook（Svix 验签）自动故障转移；支持标准群发与 **Brevo 独立单发**、Markdown/富文本双模式编辑器、常用与云端回复模板、个人邮件签名及回车极速发送。
  - **全文检索与附件导出**：内置 **D1 FTS5** 全文检索（老库升级自动 `rebuild`，支持 `LIKE` 自动降级）与 8 语言快捷筛选胶囊；支持 **Cloudflare R2 对象存储**（无绑定时自动降级为 D1 小附件兼容模式，上限 700 KB）；支持图片/PDF 沙盒预览与文本内联预览，以及邮件导出为 **`.eml` / Word（`.doc`）/ PDF**。
- **Durable Objects WebSocket 实时推信**：打开工作台后收到新邮件或发信送达状态（Brevo / Resend Webhook 回执）实时推送至前端并播放轻柔提示音，断线重连后自动同步增量。
- **验证码识别库（OTP Vault）**：自动提取入站邮件中的数字/字母动态验证码（可选 Cloudflare Workers AI 兜底识别，排除回收站与垃圾邮件），提供专属验证码取件视图、顶部快捷复制胶囊、使用标记与浏览器桌面通知。
- **全站 8 语言即时切换、同步与双语翻译**：
  - 完整原生支持 **简体中文 / 繁體中文 / English / 日本語 / 한국어 / Deutsch / Français / Español**，覆盖登录/注册/找回密码页、Cloudflare Turnstile 人机验证组件、站点默认语言、跨标签页同步、后端错误码、Scoped API Keys 权限标签、系统公告与顶部跑马灯、审计日志地理归属及操作描述。
  - 内置外语邮件双语翻译（双语对照 / 仅译文 / 原文一键切换）。
- **企业级安全、审计与精细化权限管理**：
  - **纵深安全加固**：纯 `HttpOnly` Cookie 会话 + 同源 `Origin` CSRF 校验 + 跨标签页统一登出广播、Cloudflare 分布式边缘限流绑定（`[[ratelimits]]`）、D1 敏感凭据（API Keys / Webhook 密钥 / 用户 TOTP 种子）HKDF + AES-256-GCM 静态加密（支持 `SETTINGS_KEK` 轮换）、WebSocket 一次性 30s Ticket 鉴权（`/api/me/ws-ticket`）、HMAC 签名外链图片代理与分词器级 HTML XSS 清洗加固。
  - **唯一超级管理员与灵活邀请注册**：支持 **TOTP 两步验证（2FA）**、一次性恢复码与备用邮箱找回密码；支持自定义或随机注册密钥，可用次数设为 **`0` 即为无限次**且支持使用记录审计。
  - **部署自检与 DNS 诊断**：后台内置环境变量、D1/R2/Durable Objects 绑定状态与 MX/SPF/DMARC 记录一键检测。
  - **RBAC 权限组**：可针对每个角色单独配置可用域名白名单、发件人黑名单关键词/域名模式、副邮箱上限、发信配额（无限制 / 每天 / 总数 / 仅站内 / 禁用）及 8 项细粒度功能开关。
  - **Cloudflare Turnstile 三模式人机验证**：分别为「注册 / 登录 / 创建副邮箱」独立配置「启用 / 关闭 / 按 IP 触发阈值规则」。
  - **安全操作日志**：记录登录、失败尝试、造号、删号、发信、改密、API Key 与系统配置变更等事件，支持 **1 秒自动无感实时刷新**、单条/批量删除与可配置天数的自动清理。
  - **外联图片隐私开关与个人规则**：可按账号隔离配置拦截/放行邮件外链图片；支持自定义自动过滤规则（标为已读 / 星标 / 移入回收站 / 标为垃圾邮件）。
- **外部通知与 Scoped API Keys**：支持将新邮件与验证码实时推送到 **Telegram Bot**、**自定义 Webhook** 或 **自动邮件转发**（支持全部邮件 / 按规则名单），并支持创建最小权限、可设有效期且可吊销/彻底删除的 **Scoped API Keys（`sm_live_...`）**。

---

## 技术栈

| 模块 | 技术选型 |
| :--- | :--- |
| 运行与路由 | [Cloudflare Workers](https://developers.cloudflare.com/workers/) + [Hono](https://hono.dev/) + [Zod](https://zod.dev/) |
| 前端界面 | [React 19](https://react.dev/) + [Vite 6](https://vite.dev/) + [Tailwind CSS 4](https://tailwindcss.com/) + [Lucide Icons](https://lucide.dev/) |
| 主数据库 | [Cloudflare D1](https://developers.cloudflare.com/d1/)（首次访问自动建表与迁移字段） |
| 附件存储 | [Cloudflare R2](https://developers.cloudflare.com/r2/)（主存储，流式读写与强缓存） + D1 小附件兼容回退 |
| 实时通信 | [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/)（`RelayRealtimeHub` Hibernatable WebSocket） |
| 邮件收发 | [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) + [`postal-mime`](https://github.com/postalsys/postal-mime) / [Brevo API](https://www.brevo.com/) |
| 定时任务 | Cloudflare Cron Triggers（每日 `03:00 UTC` 自动清理过期回收站邮件与可配置天数的审计日志） |

---

## 目录结构

```text
starry-mail/
├── apps/
│   ├── web/                    # React + Vite 前端工作台（打包输出至 apps/worker/dist）
│   │   ├── public/             # favicon.svg、PWA manifest
│   │   └── src/
│   │       ├── components/     # 三栏工作台、精读弹窗、撰写弹窗、自研 Liquid Glass 表单控件与审计日志等组件
│   │       │   └── settings/   # 6 个独立设置页签（个人设置、分析、用户、权限、注册密钥、系统设置）
│   │       └── lib/            # API 客户端、8 语言词典与错误码本地化、音频/缓存工具
│   └── worker/                 # Cloudflare Worker 后端 + 静态资源托管
│       ├── scripts/            # prepare-wrangler.mjs（部署时注入 D1 ID / Worker 名）
│       ├── src/
│       │   ├── db/             # schema.ts（自动建表/迁移）、seed.ts（管理员与默认设置初始化）
│       │   ├── lib/            # JWT/PBKDF2/AES-GCM/TOTP 加密、Brevo/Resend 客户端、Realtime DO
│       │   ├── routes/         # api.ts 入口 + auth/aliases/emails/me/admin/public-api/health 子路由
│       │   └── services/       # 邮件入站/出站、别名、权限组、审计日志、翻译、Turnstile、推送
│       └── test/               # Vitest 集成与解析测试（34 项核心用例）
├── e2e/                        # Playwright 375px 移动端全流程 E2E 套件与轻量模拟服务
└── packages/
    └── shared/                 # 前后端共享 TypeScript 类型、OTP 提取、随机前缀与 HTML 清洗
```

---

## 详细部署教程（Cloudflare Workers 一键流水线）

### 第一步：准备账号与仓库

1. 注册并登录 [Cloudflare](https://dash.cloudflare.com/)，将你的域名接入 Cloudflare 托管。
2. 注册 [Brevo](https://www.brevo.com/) 账号（免费额度每天可发 300 封事务邮件）。
3. 点击本仓库右上角 **Fork**，将其复制到你自己的 GitHub 账号下。

<details>
<summary>如果暂时没有域名，可免费领取一个（点击展开）</summary>

1. 前往 [DNSHE 免费域名](https://www.dnshe.com) 注册账号（[直达注册地址](https://my.dnshe.com/index.php?m=domain_hub)）。
2. 注册时可填写邀请码：**`ZL11772BA2`**（双方都可额外获得 **1 个** 免费域名注册额度）。
3. 在 Cloudflare 首页点击 **添加站点（Add a site）**，选择 Free 免费计划，将 Cloudflare 分配的两条 NS 记录填回 DNSHE 域名解析设置，等待状态变为「有效（Active）」即可。

</details>

---

### 第二步：创建 D1 数据库与 R2 存储桶

1. **创建 D1 数据库**：
   - 登录 Cloudflare 控制台 → 左侧 **存储和数据库 → D1 SQL 数据库 → 创建**。
   - 名称填写 `starry-mail-db`；创建完成后进入数据库页面，在 **概述** 上方复制 **数据库 ID**（UUID）备用。
   - （可选）如需手动执行 D1 基线迁移，可在 `apps/worker` 目录运行：`npx wrangler d1 migrations apply starry-mail-db --remote`（首次访问也会自动执行幂等建表）。
2. **创建 R2 对象存储桶（推荐，用于高速存储与预览大图/文档附件）**：
   - 左侧进入 **R2 对象存储 → 创建存储桶**，名称填写 `starry-mail-attachments`（需与 [`apps/worker/wrangler.toml`](apps/worker/wrangler.toml) 中 `bucket_name` 一致；若暂不开通 R2，可删除或注释该配置文件中的 `[[r2_buckets]]` 段，系统会自动运行在 D1 ≤700 KB 小附件兼容模式）。

---

### 第三步：关联 GitHub 导入并部署 Worker

1. 在 Cloudflare 左侧进入 **Workers 和 Pages → Create → Import a repository**，选择你 Fork 的 `starry-mail` 仓库。
2. 填写构建与部署配置：
   - **项目名称**：`starry-mail`
   - **构建命令**：
     ```bash
     corepack enable && pnpm install && pnpm --filter ../web build && node scripts/prepare-wrangler.mjs
     ```
   - **部署命令**：
     ```bash
     npx wrangler deploy --keep-vars
     ```
   - **高级设置 → 路径（根目录）**：`apps/worker`
3. 在 **构建 → 变量和机密（Build variables）** 中添加：
   - `D1_DATABASE_ID` = 第二步复制的 D1 数据库 ID
4. 点击 **部署**，等待构建完成（约 1～3 分钟）。

---

### 第四步：配置运行时环境变量与密钥

进入 Worker **`starry-mail` → 设置 → 变量和机密**，添加以下运行时变量：

| 名称 | 类型 | 必填 | 说明 |
| :--- | :---: | :---: | :--- |
| `DOMAINS` | 明文变量 | ✅ | 邮箱域名，多域名用英文逗号分隔（如 `example.com,mail.example.org`） |
| `ADMIN_EMAIL` | 明文变量 | ✅ | 唯一管理员邮箱（如 `admin@example.com`） |
| `ADMIN_PASSWORD` | **密钥（Secret）** | ✅ | 管理员登录密码 |
| `JWT_SECRET` | **密钥（Secret）** | ✅ | 登录签名密钥（任意长随机字符串） |
| `SITE_NAME` | 明文变量 | ⭕ | 站点标题，默认 `StarryMail` |
| `BREVO_API_KEY` | **密钥（Secret）** | ⭕ | 也可部署后在网页后台直接配置多个密钥 |
| `RESEND_API_KEY` | **密钥（Secret）** | ⭕ | 可选的备用发信通道（Brevo 未配置或故障时自动切换） |
| `BREVO_WEBHOOK_SECRET` | **密钥（Secret）** | ⭕ | 启用 Brevo Webhook 回调（`/api/webhooks/brevo`）时**必填**（未配置将返回 `401`），需通过请求头 `x-starrymail-webhook-secret`（向后兼容 `x-relay-webhook-secret` / `x-brevo-secret`）传递 |
| `RESEND_WEBHOOK_SECRET` | **密钥（Secret）** | ⭕ | 可选，启用 Resend Webhook 回调（`/api/webhooks/resend`）Svix 验签时**必填** |

> ⚠️ **重要提示**：请务必先保存好 `DOMAINS`、`ADMIN_EMAIL`、`ADMIN_PASSWORD` 与 `JWT_SECRET` 后再首次访问网站；首次请求会自动完成建表与唯一管理员初始化。

---

### 第五步：绑定自定义访问域名与配置收信路由

1. **绑定访问域名**：在 Worker **`starry-mail` → 设置 → 域和路由 → 添加 → 自定义域**（例如 `mail.example.com`），等待 HTTPS 证书自动签发。
2. **开启 Email Routing 收信**：
   - 回到 Cloudflare 左侧主菜单 → **电子邮件 → 电子邮件路由 → 接入域名**，按指引自动添加 MX 与 TXT 记录。
   - 进入 **路由规则 → 编辑 Catch-All（全部捕获）规则**：
     - **操作**：发送到 Worker（Send to a Worker）
     - **目标**：`starry-mail`
     - 开启状态并保存。

---

### 第六步：配置 Brevo 发信与送达回执（Webhook）

1. 登录 [Brevo](https://www.brevo.com/) → 右上角账号菜单 → **Senders, Domains & Dedicated IPs → Domains → Add a domain**，输入你的域名。
2. 将 Brevo 给出的 DNS 记录添加到 Cloudflare DNS：
   - 添加 2 条 DKIM `CNAME` 记录时请务必关闭橙色云朵代理（保持 **仅限 DNS / 灰云**），全部验证通过即可。
3. 进入 Brevo **SMTP & API → API Keys → Generate a new API key**，复制 `xkeysib-...` 密钥。
4. 登录你的 StarryMail 管理员工作台 → **管理 → 系统设置 → 发信与收信 → Brevo API Key** 粘贴保存，并可点击 **检测 Key 额度与状态** 一键校验与发送测试邮件。
5. （可选）如需在「已发送」实时显示送达/已读状态回执，可在 Brevo **Transactional → Settings → Webhooks** 添加回调地址：`https://你的域名/api/webhooks/brevo`；若使用 Resend 备用通道，可配置 `RESEND_WEBHOOK_SECRET` 并添加回调地址 `https://你的域名/api/webhooks/resend`。

---

## 本地开发与测试

```bash
# 安装依赖
corepack enable && pnpm install

# 启动后端本地 Worker (默认端口 8788)
pnpm dev:worker

# 启动前端 Vite 开发服务器
pnpm dev:web

# 运行代码规范检查
pnpm lint

# 运行前后端 TypeScript 类型检查
pnpm typecheck

# 打包前端静态资源到 apps/worker/dist
pnpm build

# 运行 Worker 解析器与完整 API 集成测试
pnpm test

# 运行 Playwright 375px 移动端端到端测试
pnpm test:e2e
```

---

## 开放 API 速查

> **推荐方式：Scoped API Keys（`sm_live_...`）**  
> 在「**个人设置 → 规则与模板 → Scoped API Keys**」中创建最小权限密钥（普通用户支持 `otp:read` / `email:read`，管理员额外支持 `user:write`，支持设置过期天数与一键吊销），无需将主密码写入外部脚本。与原有 `genToken` JWT 双轨向后兼容，统一通过 `Authorization: Bearer <token>` 请求头传递。

外部脚本或自动化程序可通过以下接口获取 Token、创建用户或拉取邮件（详见 [`apps/worker/src/services/public-api.ts`](apps/worker/src/services/public-api.ts)）：

- `POST /api/public/genToken`：传入 `{ "email": "...", "password": "..." }` 获取 7 天有效期的 Open API Token。
- `POST /api/public/emailList`：传入 `{ "token": "...", "toAddress": "...", "fromAddress": "...", "subject": "...", "limit": 20, "includeBody": false }` 查询邮件列表（支持 `Authorization: Bearer <token>` 请求头；`includeBody: false` 可跳过正文以降低读取开销）。
- `POST /api/public/emailDetail`：传入 `{ "id": 123 }`（支持 `Authorization: Bearer <token>`）按 ID 获取单封邮件完整正文。
- `POST /api/public/otp`：传入 `{ "toAddress": "...", "fromAddress": "..." }`（支持 `Authorization: Bearer <token>`）直接获取最新验证码。
- `POST /api/public/addUser`：使用管理员 Token 传入 `{ "token": "...", "localPart": "...", "domain": "...", "password": "...", "name": "..." }` 批量创建用户账号。

---

## 常见问题

- **Q：后续新增多个域名（如 `.com`、`.xyz`、`.top`）需要重新部署吗？**  
  不需要。直接在管理后台 **系统设置 → 域名与存储 → 可用域名** 追加新域名（同时在 Cloudflare 为新域名开启 Email Routing Catch-All 指向 `starry-mail`，并在 Brevo 验证发信域名）即可立即生效。
- **Q：没有绑定 R2 存储桶可以正常使用附件功能吗？**  
  可以。系统会自动识别 `R2` 绑定状态：绑定后走 R2 高速流式存储与强缓存预览；未绑定时自动以 D1 小附件兼容模式运行（单附件 ≤ 700 KB）。
- **Q：外部发来的邮件为什么通常要等 5～15 秒才看到？**  
  邮件从第三方发信服务出发后需经过对方投递队列及 Cloudflare Email Routing 的反垃圾网关扫描；一旦触发 Worker 入站逻辑，页面会通过 WebSocket 实时弹出新邮件及验证码提示，无需手动刷新。

---

## License

[MIT](./LICENSE)
