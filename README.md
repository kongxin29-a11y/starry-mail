<div align="center">

# StarryMail

![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?style=flat&logo=cloudflare&logoColor=white)
![Release](https://img.shields.io/badge/release-v1.4.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

**简体中文** | [English](./README.en.md)

基于 **Cloudflare 全栈无服务器架构** 构建的现代多域名邮箱平台。  
只需一个托管在 Cloudflare 的域名（支持免费域名），即可零服务器成本拥有实时推信、验证码自动提取、多引擎双语翻译、Brevo / Resend 双通道发信、RBAC 权限组、8 国语言即时切换、端到端静态加密与审计日志的完整邮件工作台。

</div>

---

## 核心特性

- **零独立服务器部署**：完全运行在 Cloudflare Workers + D1 + Durable Objects + Email Routing 之上，首次访问自动建表与迁移（`ensureSchema` / `ensureSeeded`），无需手动导入 SQL。
- **精致三栏工作台与自定义表单控件**：
  - 冰银浅色玻璃与纯澈暗夜深色自由切换，全站默认统一**微软雅黑**，支持跨标签页主题与语言同步。
  - 整套自研交互组件（`GlassSelect`、`GlassDatePicker`、`GlassNumberInput`、`GlassRangeSlider`、`GlassCheckbox`、`GlassTextarea`、`GlassDialog`），统一焦点陷阱与键盘导航体验。
  - **按需拆包极速加载**：精读页、撰写弹窗、命令面板与设置工作台全部懒加载，首屏主包仅 **~50 kB（gzip）**，兼顾 PWA 安装与 `/assets/*` 强缓存。
- **完整收发信、检索与导出**：
  - **收信**：通过 Cloudflare Email Routing Catch-All + `postal-mime` 原生解析 MIME/HTML/内联资源，支持站内用户零额度直投、自定义过滤规则及防重放垃圾邮件识别。
  - **发信**：以 **Brevo Transactional API** 为主（支持多 Key 故障转移、并发额度检测与独立单发），可选 **Resend** 备用通道及 Webhook（Brevo / Resend Svix 验签）实时回执；支持 Markdown/富文本双模式、模板、签名与附件大小预校验。
  - **检索与附件**：D1 FTS5 全文检索（自动降级 `LIKE`）；Cloudflare R2 大附件流式存储（未绑定时自动回退 D1 ≤ 700 KB 兼容模式）；沙盒化图片/PDF/文本预览，以及 **`.eml` / Word / PDF** 导出。
- **实时推信与验证码库（OTP Vault）**：
  - 基于 Durable Objects Hibernatable WebSocket（一次性 30s Ticket + Nonce 防重放），新邮件与送达状态实时推送并支持断线重连增量同步。
  - 自动识别入站动态验证码（可选 Workers AI `@cf/meta/llama-3.1-8b-instruct-fast` 兜底），提供取件视图、顶部快捷复制与桌面通知。
- **8 国语言即时切换与智能翻译**：
  - 原生覆盖 **简体中文 / 繁體中文 / English / 日本語 / 한국어 / Deutsch / Français / Español**，覆盖登录/注册/找回密码页、API 错误码、通知公告与审计日志；悬停语言菜单自动预取语言包，切换零延迟。
  - 邮件翻译支持 `auto` / `openai` / `deepl` / `workers_ai` / `free` 模式，显式指定引擎失败时 fail-closed 不泄露原文到免费接口；支持译文/原文对照切换。
- **安全加固、权限管理与审计日志**：
  - 纯 `HttpOnly` Cookie 会话 + 同源 `Origin` CSRF 防护 + 跨标签页登出广播；Cloudflare `[[ratelimits]]` 分布式边缘限流；严格 CSP 与 HMAC 签名外链图片代理；单次 `DOMParser` 隔离测高与 XSS 净化。
  - D1 敏感密钥与 TOTP 种子采用 HKDF + AES-256-GCM 加密（支持 `SETTINGS_KEK` / `SETTINGS_KEK_PREVIOUS` 零停机轮换）；支持 TOTP 两步验证、一次性恢复码与备用邮箱找回密码。
  - 灵活的邀请注册码（`0` 次即为无限次）、RBAC 权限组（域名白名单、黑名单、副邮箱上限、发信配额与 8 项功能开关）与 Turnstile 三模式校验。
  - 安全操作日志支持 **15 秒无感自动刷新**、单条/批量删除、一键导出纯白表头左对齐 **Excel (`.xlsx`)**（文件名随当前语言切换）与 Cron 自动清理。
- **开放能力与外部通知**：
  - 支持 **Telegram Bot**、**自定义 Webhook** 及 **自动邮件转发** 实时推送。
  - 支持最小权限、可设过期与吊销的 **Scoped API Keys（`sm_live_...`）**，与旧版 `genToken` JWT 严格隔离。

---

## 技术栈

| 模块 | 技术选型 |
| :--- | :--- |
| 运行与路由 | [Cloudflare Workers](https://developers.cloudflare.com/workers/) + [Hono](https://hono.dev/) + `@starry-mail/shared`（[Zod](https://zod.dev/)） |
| 前端界面 | [React 19](https://react.dev/) + [Vite 6](https://vite.dev/) + [Tailwind CSS 4](https://tailwindcss.com/) + [Lucide Icons](https://lucide.dev/) |
| 主数据库 | [Cloudflare D1](https://developers.cloudflare.com/d1/)（自动建表、FTS5 与表达式/部分索引） |
| 附件存储 | [Cloudflare R2](https://developers.cloudflare.com/r2/)（主存储，流式读写） + D1 小附件兼容回退 |
| 实时通信 | [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/)（Hibernatable WebSocket） |
| 邮件收发 | [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) + [`postal-mime`](https://github.com/postalsys/postal-mime) / [Brevo](https://www.brevo.com/) / Resend |
| 质量保障 | 严格 TypeScript（零 `any`）+ ESLint + 45 项 Vitest 核心测试 + Playwright 桌面端 E2E（1280px） |

---

## 目录结构

```text
starry-mail/
├── apps/
│   ├── web/                    # React + Vite 前端（构建输出至 apps/worker/dist）
│   │   ├── public/             # _headers（CSP/immutable）、sw.js、favicon.svg、theme-init.js
│   │   └── src/
│   │       ├── components/     # 三栏工作台、精读/撰写/命令面板、自定义表单与审计日志
│   │       │   └── settings/   # 8 个设置模块（个人、分析、用户、权限、注册密钥、系统、API Keys、更新）
│   │       ├── hooks/          # useFocusTrap、useTurnstile 等复用 Hook
│   │       └── lib/            # API 客户端、缓存、导出、头像处理、8 语言词典与错误本地化
│   └── worker/                 # Cloudflare Worker 后端与静态资源托管
│       ├── migrations/         # D1 基线 SQL 迁移（0001_init.sql）
│       ├── scripts/            # prepare-wrangler.mjs（部署注入 D1 ID / Worker 名）
│       ├── src/
│       │   ├── db/             # schema.ts、seed.ts
│       │   ├── lib/            # 加密、Brevo/Resend 客户端、Realtime DO、DB 工具
│       │   ├── routes/         # api.ts 入口与 auth/aliases/emails/me/admin/public-api/health
│       │   └── services/       # 收发信、别名、权限、翻译、审计、Turnstile、外部通知
│       └── test/               # parser / i18n-guard / entrypoint / worker 集成测试（45 项）
├── docs/                       # 架构说明、安全与密钥轮换指南、贡献指南
├── e2e/                        # Playwright 桌面 1280px E2E 与模拟服务
└── packages/shared/            # 前后端共享类型、OTP 提取、随机前缀与 HTML/CSS 净化器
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
   - Cloudflare 控制台 → **存储和数据库 → D1 SQL 数据库 → 创建**，名称填写 `starry-mail-db`。
   - 复制 **数据库 ID（UUID）** 备用。（首次访问会自动幂等建表，也可手动执行 `npx wrangler d1 migrations apply starry-mail-db --remote`。）
2. **创建 R2 存储桶（推荐）**：
   - 左侧进入 **R2 对象存储 → 创建存储桶**，名称填写 `starry-mail-attachments`（与 [`apps/worker/wrangler.toml`](apps/worker/wrangler.toml) 一致；若暂不开通可注释 `[[r2_buckets]]` 段，自动降级 D1 ≤ 700 KB 附件模式）。
   - [`apps/worker/wrangler.toml`](apps/worker/wrangler.toml) 已预置 `[ai]`（Workers AI）与 `[[ratelimits]]`（边缘限流）绑定。

---

### 第三步：关联 GitHub 导入并部署 Worker

1. Cloudflare 控制台 → **Workers 和 Pages → Create → Import a repository**，选择你 Fork 的 `starry-mail` 仓库。
2. 填写构建配置：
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
4. 点击 **部署**，等待约 1～3 分钟完成。

---

### 第四步：配置运行时环境变量与密钥

进入 Worker **`starry-mail` → 设置 → 变量和机密**，添加以下变量：

| 名称 | 类型 | 必填 | 说明 |
| :--- | :---: | :---: | :--- |
| `DOMAINS` | 明文变量 | ✅ | 邮箱域名，多域名用英文逗号分隔（如 `example.com,mail.example.org`） |
| `ADMIN_EMAIL` | 明文变量 | ✅ | 唯一管理员邮箱（如 `admin@example.com`） |
| `ADMIN_PASSWORD` | **密钥（Secret）** | ✅ | 管理员登录密码 |
| `JWT_SECRET` | **密钥（Secret）** | ✅ | 登录签名密钥（任意长随机字符串） |
| `SETTINGS_KEK` | **密钥（Secret）** | ⭕ | 独立的 AES-256-GCM 静态加密主密钥（未设置时回退到 `JWT_SECRET`） |
| `SETTINGS_KEK_PREVIOUS` | **密钥（Secret）** | ⭕ | 轮换 `SETTINGS_KEK` 时填入旧密钥实现零停机平滑解密 |
| `SITE_NAME` | 明文变量 | ⭕ | 站点标题，默认 `StarryMail` |
| `BREVO_API_KEY` | **密钥（Secret）** | ⭕ | 也可部署后在网页后台直接配置多个密钥 |
| `RESEND_API_KEY` | **密钥（Secret）** | ⭕ | 可选备用发信通道（Brevo 未配置或故障时自动切换） |
| `BREVO_WEBHOOK_SECRET` | **密钥（Secret）** | ⭕ | 启用 Brevo Webhook（`/api/webhooks/brevo`）时**必填**（未配置返回 `401`），通过请求头 `x-starrymail-webhook-secret` 传递 |
| `RESEND_WEBHOOK_SECRET` | **密钥（Secret）** | ⭕ | 可选，Resend Webhook（`/api/webhooks/resend`）的 Svix 签名密钥 |

> ⚠️ 请务必先保存 `DOMAINS`、`ADMIN_EMAIL`、`ADMIN_PASSWORD`、`JWT_SECRET` 后再首次访问网站。

---

### 第五步：绑定自定义访问域名与收信路由

1. **绑定访问域名**：Worker **`starry-mail` → 设置 → 域和路由 → 添加 → 自定义域**（如 `mail.example.com`），等待 HTTPS 证书签发。
2. **开启 Email Routing 收信**：
   - Cloudflare 左侧菜单 → **电子邮件 → 电子邮件路由 → 接入域名**，按指引自动添加 MX 与 TXT 记录。
   - **路由规则 → 编辑 Catch-All**：操作选择 **发送到 Worker**，目标选择 **`starry-mail`**，启用并保存。

---

### 第六步：配置 Brevo 发信与送达回执（Webhook）

1. 登录 [Brevo](https://www.brevo.com/) → 右上角账号菜单 → **Senders, Domains & Dedicated IPs → Domains → Add a domain**，输入你的域名。
2. 将 Brevo 给出的 DNS 记录添加到 Cloudflare DNS：
   - 添加 2 条 DKIM `CNAME` 记录时请务必关闭橙色云朵代理（保持 **仅限 DNS / 灰云**），全部验证通过即可。
3. 进入 Brevo **SMTP & API → API Keys → Generate a new API key**，复制 `xkeysib-...` 密钥。
4. 登录 StarryMail 管理后台 → **管理 → 系统设置 → 发信与收信 → Brevo API Key** 粘贴保存，点击 **检测 Key 额度与状态** 一键校验并发送测试邮件。
5. （可选）如需在「已发送」实时显示送达/已读状态，可在 Brevo **Transactional → Settings → Webhooks** 添加回调地址：`https://你的域名/api/webhooks/brevo`；若使用 Resend 备用通道，可配置 `RESEND_WEBHOOK_SECRET` 并添加 `https://你的域名/api/webhooks/resend`。

---

## 本地开发与测试

```bash
# 安装依赖（需要 Node.js >= 22.6）
corepack enable && pnpm install

# 启动后端 Worker / 前端 Vite 开发服务
pnpm dev:worker
pnpm dev:web

# 代码规范检查与全端类型检查（web / worker / shared）
pnpm lint
pnpm typecheck

# 打包前端并运行测试
pnpm build
pnpm test
pnpm test:e2e
```

---

## 开放 API 速查

> **推荐：Scoped API Keys（`sm_live_...`）**  
> 在「**个人设置 → 规则与模板 → Scoped API Keys**」创建最小权限密钥（普通用户支持 `otp:read` / `email:read`，管理员额外支持 `user:write`，支持到期时间与一键吊销），通过 `Authorization: Bearer <token>` 调用。

- `POST /api/public/genToken`：获取自动化接口专用 JWT（已与网页登录会话隔离）。
- `POST /api/public/emailList`：查询邮件列表（`includeBody: false` 可跳过正文降低读库开销）。
- `POST /api/public/emailDetail`：按 ID 读取单封完整邮件。
- `POST /api/public/otp`：获取最新验证码。
- `POST /api/public/addUser`：管理员批量创建账号。

---

## 许可证 / License

### 中文

```text
MIT 许可证

版权所有 (c) 2026 StarryMail

特此免费授予任何获得本软件及相关文档文件（以下简称“本软件”）副本的人，
无限制地处置本软件的权利，包括但不限于使用、复制、修改、合并、发布、分发、
再许可和/或销售本软件副本的权利，并允许获得本软件的人享有上述权利，
但须符合以下条件：

上述版权声明和本许可声明应包含在本软件的所有副本或实质性部分中。

本软件按“原样”提供，不附带任何形式的明示或默示担保，包括但不限于对适销性、
特定用途适用性和非侵权性的担保。在任何情况下，作者或版权持有人均不对因本软件
或使用本软件及其他交易而产生或与之相关的任何索赔、损害或其他责任承担责任，
无论是在合同诉讼、侵权诉讼或其他诉讼中。
```

### English

```text
MIT License

Copyright (c) 2026 StarryMail

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
