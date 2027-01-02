<div align="center">

# StarryMail

![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?style=flat&logo=cloudflare&logoColor=white)
![Release](https://img.shields.io/badge/release-v1.4.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

[简体中文](./README.md) | **English**

A modern multi-domain email platform built on **Cloudflare's full-stack serverless architecture**.  
With a single domain hosted on Cloudflare (free domains supported), get real-time push, automatic OTP extraction, multi-engine bilingual translation, Brevo / Resend dual-channel delivery, RBAC permission groups, instant 8-language switching, AES-256-GCM encryption at rest, and live audit logs — with zero standalone server cost.

</div>

---

## Key Features

- **Zero Standalone Server Cost**: Runs entirely on Cloudflare Workers + D1 + Durable Objects + Email Routing with automatic schema initialization and migration (`ensureSchema` / `ensureSeeded`) on first visit.
- **Refined 3-Column Workspace & Custom Controls**:
  - Crisp Ice Silver Light Mode and clean Aurora Dark Mode, using **Microsoft YaHei** as the default font on Windows with cross-platform fallbacks and cross-tab theme/language sync.
  - Full custom control suite (`GlassSelect`, `GlassDatePicker`, `GlassNumberInput`, `GlassRangeSlider`, `GlassCheckbox`, `GlassTextarea`, `GlassDialog`) with shared focus traps and keyboard navigation.
  - **Lazy Code Splitting**: Reading modal, composer, command palette, and settings workspace load on demand — keeping the initial entry bundle around **~50 kB (gzip)** with immutable `/assets/*` caching and PWA support.
- **Complete Mail, Search & Export Engine**:
  - **Inbound**: Cloudflare Email Routing Catch-All + `postal-mime` MIME/HTML/CID parsing, zero-quota internal delivery, custom filter rules, and spam classification.
  - **Outbound**: Powered by **Brevo Transactional API** (multi-key failover, quota diagnostics, individual send) with optional **Resend** failover and Svix/Brevo webhook delivery receipts; dual Markdown/Rich-Text editor, templates, signature, and pre-read attachment size checks.
  - **Search & Storage**: D1 FTS5 full-text search (with `LIKE` fallback); Cloudflare R2 large attachment streaming (auto-falls back to D1 ≤ 700 KB mode); sandboxed image/PDF/text previews; **`.eml` / Word / PDF** export.
- **Real-Time Push & OTP Vault**:
  - Durable Objects Hibernatable WebSocket with one-time 30s HMAC tickets, nonce replay protection, chimes, and reconnect delta sync.
  - Automatic OTP extraction with optional Workers AI (`@cf/meta/llama-3.1-8b-instruct-fast`) fallback, dedicated vault view, quick-copy pill, and desktop notifications.
- **Instant 8-Language UI & Multi-Engine Translation**:
  - Native **简体中文 / 繁體中文 / English / 日本語 / 한국어 / Deutsch / Français / Español** across Auth screens, API errors, notices, and audit logs — idle-free with hover/focus prefetch for zero-lag switching.
  - Supports `auto` / `openai` / `deepl` / `workers_ai` / `free` translation modes; explicit providers fail closed rather than silently falling back to free public endpoints.
- **Security Hardening, RBAC & Audit Logs**:
  - Pure `HttpOnly` Cookie sessions + Origin CSRF checks + cross-tab logout; Cloudflare `[[ratelimits]]` edge limits; strict CSP + HMAC-signed image proxy; single-pass `DOMParser` sanitization and offscreen height measurement.
  - HKDF + AES-256-GCM encryption for D1 secrets and TOTP seeds with `SETTINGS_KEK` / `SETTINGS_KEK_PREVIOUS` rotation; TOTP 2FA, one-time recovery codes, and backup email reset.
  - Flexible invite codes (`maxUses = 0` for unlimited), RBAC groups, 3-mode Turnstile rules, and **15s silent auto-refreshing** audit logs with localized **Excel (`.xlsx`)** export.
- **Notifications & Open API**:
  - Real-time push to **Telegram Bot**, **Custom Webhook**, or **Auto Email Forwarding**.
  - Least-privilege, revocable **Scoped API Keys (`sm_live_...`)** isolated from web sessions.

---

## Tech Stack

| Module | Technology |
| :--- | :--- |
| Runtime & Routing | [Cloudflare Workers](https://developers.cloudflare.com/workers/) + [Hono](https://hono.dev/) + `@starry-mail/shared` ([Zod](https://zod.dev/)) |
| Frontend UI | [React 19](https://react.dev/) + [Vite 6](https://vite.dev/) + [Tailwind CSS 4](https://tailwindcss.com/) + [Lucide Icons](https://lucide.dev/) |
| Database | [Cloudflare D1](https://developers.cloudflare.com/d1/) (auto-migrated, FTS5, partial & expression indexes) |
| Storage | [Cloudflare R2](https://developers.cloudflare.com/r2/) + D1 small-attachment fallback |
| Realtime | [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/) (Hibernatable WebSocket) |
| Mail Delivery | [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) + [`postal-mime`](https://github.com/postalsys/postal-mime) / [Brevo](https://www.brevo.com/) / Resend |
| Quality | Strict TypeScript (zero `any`) + ESLint + 45 Vitest tests + Playwright desktop E2E (1280px) |

---

## Detailed Deployment Guide (Cloudflare Workers)

### Step 1: Prepare Accounts & Repository
1. Register and log in to [Cloudflare](https://dash.cloudflare.com/) and add your domain.
2. Register a [Brevo](https://www.brevo.com/) account (free tier includes 300 transactional emails/day).
3. Click **Fork** to copy this repository to your GitHub account.

<details>
<summary>Need a free domain? Claim one here (click to expand)</summary>

1. Sign up at [DNSHE Free Domain](https://www.dnshe.com) ([direct signup](https://my.dnshe.com/index.php?m=domain_hub)).
2. Enter invite code **`ZL11772BA2`** during registration (both parties receive 1 extra free domain quota).
3. In Cloudflare Dashboard, click **Add a site**, pick the **Free** plan, and set the two Cloudflare NS records in DNSHE until the status turns **Active**.

</details>

### Step 2: Create D1 Database & R2 Bucket
1. **D1 Database**: Create `starry-mail-db` under **Storage & Databases → D1 SQL Database** and copy its **Database ID (UUID)**. (First visit initializes the schema automatically, or run `npx wrangler d1 migrations apply starry-mail-db --remote`.)
2. **R2 Bucket (recommended)**: Create `starry-mail-attachments` matching `apps/worker/wrangler.toml` (or comment out `[[r2_buckets]]` for D1 ≤ 700 KB compatibility mode). `[ai]` and `[[ratelimits]]` bindings are preconfigured in `wrangler.toml`.

### Step 3: Import & Deploy Worker from GitHub
1. Cloudflare Dashboard → **Workers & Pages → Create → Import a repository** → choose your forked `starry-mail`.
2. Build settings:
   - **Project name**: `starry-mail`
   - **Build command**: `corepack enable && pnpm install && pnpm --filter ../web build && node scripts/prepare-wrangler.mjs`
   - **Deploy command**: `npx wrangler deploy --keep-vars`
   - **Root directory**: `apps/worker`
3. Add build variable **`D1_DATABASE_ID`** = UUID from Step 2, then click **Deploy**.

### Step 4: Configure Runtime Variables & Secrets
Under Worker **`starry-mail` → Settings → Variables and Secrets**:

| Name | Type | Required | Description |
| :--- | :---: | :---: | :--- |
| `DOMAINS` | Plaintext | ✅ | Comma-separated domains (e.g. `example.com,mail.example.org`) |
| `ADMIN_EMAIL` | Plaintext | ✅ | Super admin email |
| `ADMIN_PASSWORD` | **Secret** | ✅ | Super admin password |
| `JWT_SECRET` | **Secret** | ✅ | Long random JWT signing secret |
| `SETTINGS_KEK` | **Secret** | ⭕ | Dedicated AES-256-GCM key for D1 secrets & TOTP seeds (falls back to `JWT_SECRET`) |
| `SETTINGS_KEK_PREVIOUS` | **Secret** | ⭕ | Previous KEK for zero-downtime rotation |
| `SITE_NAME` | Plaintext | ⭕ | Site title (default `StarryMail`) |
| `BREVO_API_KEY` | **Secret** | ⭕ | Optional; configurable in the admin UI with multi-key failover |
| `RESEND_API_KEY` | **Secret** | ⭕ | Optional fallback outbound provider |
| `BREVO_WEBHOOK_SECRET` | **Secret** | ⭕ | Required when enabling `/api/webhooks/brevo` (passed via `x-starrymail-webhook-secret`) |
| `RESEND_WEBHOOK_SECRET` | **Secret** | ⭕ | Optional Svix signing secret for `/api/webhooks/resend` |

### Step 5: Bind Custom Domain & Email Routing
1. Add your custom domain (e.g. `mail.example.com`) under **`starry-mail` → Settings → Domains & Routes**.
2. Enable **Email → Email Routing** on your domain, and point the **Catch-All** rule to Worker **`starry-mail`**.

### Step 6: Configure Brevo Outbound & Webhooks
1. Log in to [Brevo](https://www.brevo.com/) → **Senders, Domains & Dedicated IPs → Domains → Add a domain**.
2. Add Brevo's DNS records in Cloudflare DNS (keep the 2 DKIM `CNAME` records **DNS Only / grey cloud**).
3. Create an API key under **SMTP & API → API Keys** (`xkeysib-...`).
4. Paste it in StarryMail **Admin → System Settings → Mail Delivery → Brevo API Key**, save, and click **Check Key Quota & Status** to verify and send a test email.
5. *(Optional)* Register `https://your-domain/api/webhooks/brevo` in Brevo **Transactional → Settings → Webhooks** (and `https://your-domain/api/webhooks/resend` if using Resend).

---

## Local Development & Testing

```bash
corepack enable && pnpm install   # Requires Node.js >= 22.6
pnpm dev:worker
pnpm dev:web
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm test:e2e
```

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
