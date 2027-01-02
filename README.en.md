<div align="center">

# StarryMail

![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?style=flat&logo=cloudflare&logoColor=white)
![Release](https://img.shields.io/badge/release-v1.3.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

[简体中文](./README.md) | **English**

An all-in-one **Apple Liquid Glass** multi-domain email platform built on **Cloudflare's full-stack serverless architecture**.  
With just one domain hosted on Cloudflare, you can build a complete email workspace with zero standalone server cost—featuring real-time push, automatic OTP extraction, R2 large attachment streaming, RBAC permission groups, instant 8-language switching with cross-tab sync, bilingual translation, distributed edge rate limiting, D1 AES-GCM secret encryption, and real-time security audit logs.

</div>

---

## Key Highlights

- **Zero Standalone Server Cost**: Runs entirely on Cloudflare Workers + D1 + Durable Objects + Email Routing, with built-in automatic schema initialization (`ensureSchema` / `ensureSeeded`) on first visit—no manual SQL import needed.
- **Authentic Liquid Glass Workspace & Custom UI Controls**:
  - Switch freely between translucent Ice Silver Light Mode and Aurora Dark Mode, synced across browser tabs.
  - **Custom Liquid Glass Form Suite**: Replaces native selects, checkboxes, ranges, dates, number inputs, dialogs, and resize handles (`GlassSelect`, scrollable Year/Month & type-ahead `GlassDatePicker`, `GlassNumberInput`, `GlassRangeSlider`, `GlassCheckbox`, `GlassTextarea`, and `GlassDialog`).
  - **0ms Instant Alias Minting & Auto-Sized Reading View**: Generate addresses with instant clipboard copy, tag grouping, color badges, pin sorting, pause receiving, and batch delete; emails auto-size to full content height via an isolated offscreen measurer with a manual Liquid Glass resize grip.
  - Responsive 375px mobile drawer navigation and PWA installation support.
- **Full-Featured Mail & Attachment Engine**:
  - **Inbound**: Native MIME parsing via Cloudflare Email Routing Catch-All + `postal-mime` (plain text, HTML, inline resources, attachments), plus zero-quota internal delivery between users.
  - **Outbound**: Powered by **Brevo Transactional API** with multi-API-key failover & quota diagnostics, plus **Resend** automatic failover and **Resend Webhook (Svix)** verification; supports Standard Batch and **Brevo Individual Send**, Markdown/Rich-Text dual editor, local & cloud reply templates, personal signature, and Enter-to-send.
  - **Full-Text Search & Export**: Built-in **D1 FTS5** search with `LIKE` fallback and **Cloudflare R2** object storage (auto-falls back to D1 ≤ 700 KB compatibility mode when R2 is not bound); sandboxed image/PDF/text preview; export emails as **`.eml` / Word (`.doc`) / PDF**.
- **Durable Objects WebSocket Real-Time Push**: Real-time delivery of incoming emails and outbound status receipts (Brevo / Resend Webhooks) with gentle notification chimes and automatic delta sync on reconnect.
- **OTP Vault**: Automatically extracts numeric/alphanumeric verification codes from inbound mail (optional Cloudflare Workers AI fallback, excluding Trash & Spam), with quick-copy pill, used-status toggle, and browser desktop notifications.
- **Instant 8-Language UI, Cross-Tab Sync & Bilingual Translation**:
  - Native support for **简体中文 / 繁體中文 / English / 日本語 / 한국어 / Deutsch / Français / Español** across the Auth view, Cloudflare Turnstile widget, site default language (`defaultLang`), cross-tab `storage` sync, localized API error codes, Scoped API Keys, system notices/marquee, and localized audit log geo-locations and descriptions.
  - Built-in bilingual email translation (Bilingual / Translation-only / Original toggle).
- **Enterprise-Grade Security, Audit & Fine-Grained RBAC**:
  - **Defense in Depth**: Pure `HttpOnly` Cookie sessions + Origin CSRF checks + cross-tab logout broadcast, Cloudflare `[[ratelimits]]` edge rate limiting, HKDF + AES-256-GCM at-rest encryption for D1 secrets & TOTP seeds (with `SETTINGS_KEK` rotation), one-time WS tickets, HMAC-signed external image proxy, and tokenizer-based HTML XSS sanitization.
  - **Single Super Admin & Unlimited Invites**: Supports **TOTP 2FA**, one-time recovery codes, and backup email password reset; invite codes support custom/random codes where **`maxUses = 0` means unlimited uses**.
  - **Setup Check & DNS Diagnostics**: One-click check for environment variables, D1/R2/DO bindings, and MX/SPF/DMARC DNS records.
  - **RBAC Role Groups & Turnstile**: Per-role domain allowlists, sender blacklist patterns, alias limits, send quotas, 8 granular permissions, and 3-mode Turnstile protection (Sign Up / Sign In / Mint Alias).
  - **Live Security Audit Logs**: Records auth, admin, API key, and mail events with **1s silent auto-refresh**, single/batch delete, and configurable cron retention.
- **External Notifications & Scoped API Keys**: Push new emails and OTPs to **Telegram Bot**, **Custom Webhook**, or **Auto Email Forwarding**, and issue revocable, permanently deletable **Scoped API Keys (`sm_live_...`)**.

---

## Tech Stack

| Module | Technology |
| :--- | :--- |
| Runtime & Routing | [Cloudflare Workers](https://developers.cloudflare.com/workers/) + [Hono](https://hono.dev/) + [Zod](https://zod.dev/) |
| Frontend UI | [React 19](https://react.dev/) + [Vite 6](https://vite.dev/) + [Tailwind CSS 4](https://tailwindcss.com/) + [Lucide Icons](https://lucide.dev/) |
| Primary Database | [Cloudflare D1](https://developers.cloudflare.com/d1/) (auto-initialized & migrated on first visit) |
| Attachment Storage | [Cloudflare R2](https://developers.cloudflare.com/r2/) (primary streaming storage) + D1 small-attachment fallback |
| Realtime | [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/) (`RelayRealtimeHub` Hibernatable WebSocket) |
| Mail Delivery | [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) + [`postal-mime`](https://github.com/postalsys/postal-mime) / [Brevo API](https://www.brevo.com/) |
| Scheduled Tasks | Cloudflare Cron Triggers (daily `03:00 UTC` cleanup for expired Trash, aliases, and configurable-retention audit logs) |

---

## Project Structure

```text
starry-mail/
├── apps/
│   ├── web/                    # React + Vite frontend workspace (outputs to apps/worker/dist)
│   │   ├── public/             # _headers (CSP), favicon.svg, theme-init.js, PWA manifest
│   │   └── src/
│   │       ├── components/     # 3-column workspace, reading modal, composer, custom Glass controls, audit logs
│   │       │   └── settings/   # 6 standalone settings tabs (Personal, Analysis, Users, Permissions, Invites, System)
│   │       └── lib/            # API client, DOMPurify sanitizer, 8-language & API error localization, audio/cache utils
│   └── worker/                 # Cloudflare Worker backend + static asset hosting
│       ├── scripts/            # prepare-wrangler.mjs (injects D1 ID / Worker name at deploy time)
│       ├── src/
│       │   ├── db/             # schema.ts (auto-create/migrate), seed.ts (admin & default settings)
│       │   ├── lib/            # JWT/PBKDF2/AES-GCM/TOTP crypto, Brevo/Resend providers, Realtime DO
│       │   ├── routes/         # api.ts entry + auth/aliases/emails/me/admin/public-api/health sub-routers
│       │   └── services/       # inbound/outbound mail, aliases, RBAC, audit logs, translate, Turnstile, push
│       └── test/               # SQLite D1 test stub & Vitest integration tests (34 core cases)
├── e2e/                        # Playwright 375px mobile E2E suite & lightweight mock server
└── packages/
    └── shared/                 # Shared TypeScript types, OTP extractor, random prefix & HTML sanitizer
```

---

## Detailed Deployment Guide (Cloudflare Workers)

### Step 1: Prepare Accounts & Repository
1. Register and log in to Cloudflare, and add your domain to Cloudflare.
2. Register a [Brevo](https://www.brevo.com/) account (free tier includes 300 transactional emails/day).
3. Click **Fork** at the top right of this repository to copy it to your GitHub account.
4. **Don't have a domain yet? Get one for free:**
   - Sign up at **DNSHE Free Domain**.
   - Enter invite code **`ZL11772BA2`** during registration (both parties receive 1 extra free domain quota).
   - In Cloudflare Dashboard, click **Add a site**, choose the **Free** plan, and update the two Cloudflare NS records in DNSHE until the domain status becomes **Active**.

### Step 2: Create D1 Database & R2 Bucket
1. **Create D1 Database**:
   - In Cloudflare Dashboard → **Storage & Databases → D1 SQL Database → Create**.
   - Name it `starry-mail-db`, then copy the **Database ID (UUID)** from the Overview page.
   - (Optional) To apply D1 baseline migrations manually, run `npx wrangler d1 migrations apply starry-mail-db --remote` inside `apps/worker` (first visit also runs idempotent auto-initialization).
2. **Create R2 Bucket** (recommended for fast large image/document previews):
   - Go to **R2 Object Storage → Create bucket**, name it `starry-mail-attachments` (matching `bucket_name` in `apps/worker/wrangler.toml`; if you skip R2, remove or comment out `[[r2_buckets]]` in `wrangler.toml` to run in D1 ≤ 700 KB compatibility mode).

### Step 3: Import & Deploy Worker from GitHub
1. In Cloudflare Dashboard → **Workers & Pages → Create → Import a repository**, select your forked `starry-mail` repo.
2. Configure build & deploy settings:
   - **Project name**: `starry-mail`
   - **Build command**:
     `corepack enable && pnpm install && pnpm --filter ../web build && node scripts/prepare-wrangler.mjs`
   - **Deploy command**:
     `npx wrangler deploy --keep-vars`
   - **Advanced → Root directory**: `apps/worker`
3. Under **Build → Build variables**, add:
   - `D1_DATABASE_ID` = the D1 Database ID copied in Step 2.
4. Click **Deploy** and wait 1–3 minutes.

### Step 4: Configure Runtime Environment Variables & Secrets
Go to Worker **`starry-mail` → Settings → Variables and Secrets** and add:

| Name | Type | Required | Description |
| :--- | :---: | :---: | :--- |
| `DOMAINS` | Plaintext | ✅ | Comma-separated mail domains (e.g. `example.com,mail.example.org`) |
| `ADMIN_EMAIL` | Plaintext | ✅ | Super admin email (e.g. `admin@example.com`) |
| `ADMIN_PASSWORD` | **Secret** | ✅ | Super admin password |
| `JWT_SECRET` | **Secret** | ✅ | Long random string for JWT signing |
| `SITE_NAME` | Plaintext | ⭕ | Site title, defaults to `StarryMail` |
| `BREVO_API_KEY` | **Secret** | ⭕ | Optional; can also be configured in the web admin console |
| `RESEND_API_KEY` | **Secret** | ⭕ | Optional fallback outbound provider (used when Brevo is unconfigured or fails over) |
| `BREVO_WEBHOOK_SECRET` | **Secret** | ⭕ | **Required** when enabling `/api/webhooks/brevo` (returns `401` if unset); pass via `x-starrymail-webhook-secret` (backward-compatible with `x-relay-webhook-secret` / `x-brevo-secret`) |
| `RESEND_WEBHOOK_SECRET` | **Secret** | ⭕ | Optional Svix signing secret for `/api/webhooks/resend` |

> ⚠️ **Important**: Save `DOMAINS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `JWT_SECRET` before your first visit; the first request automatically initializes the database schema and super admin account.

### Step 5: Bind Custom Domain & Configure Email Routing
1. **Custom Domain**: In Worker **`starry-mail` → Settings → Domains & Routes → Add → Custom Domain** (e.g. `mail.example.com`).
2. **Enable Email Routing**:
   - Go to **Email → Email Routing** for your domain and follow the wizard to add MX and TXT records.
   - Go to **Routing rules → Edit Catch-All**:
     - **Action**: Send to a Worker
     - **Destination**: `starry-mail`
     - Enable and save.

### Step 6: Configure Brevo Outbound & Delivery Webhooks
1. Log in to [Brevo](https://www.brevo.com/) → **Senders, Domains & Dedicated IPs → Domains → Add a domain**.
2. Add the DNS records provided by Brevo to Cloudflare DNS (turn **Proxy OFF / DNS Only (grey cloud)** for the 2 DKIM `CNAME` records).
3. Go to **SMTP & API → API Keys → Generate a new API key** and copy your `xkeysib-...` key.
4. Log in to StarryMail Admin Console → **Admin → System Settings → Mail Delivery → Brevo API Key**, paste and save, then click **Check Key Quota & Status** to verify and send a test email.
5. *(Optional)* To receive real-time delivery/open status in Sent, add `https://your-domain/api/webhooks/brevo` under Brevo **Transactional → Settings → Webhooks**; if using Resend fallback, configure `RESEND_WEBHOOK_SECRET` and register `https://your-domain/api/webhooks/resend`.

---

## Local Development & Testing

```bash
# Install dependencies
corepack enable && pnpm install

# Start local Worker (default port 8788)
pnpm dev:worker

# Start frontend Vite dev server
pnpm dev:web

# Run ESLint code check
pnpm lint

# Run TypeScript typecheck
pnpm typecheck

# Build frontend assets to apps/worker/dist
pnpm build

# Run Worker parser & API integration tests
pnpm test

# Run Playwright 375px mobile E2E tests
pnpm test:e2e
```

---

## Open API Quick Reference

> **Recommended: Scoped API Keys (`sm_live_...`)**  
> Create least-privilege, revocable keys under **Personal Settings → Rules & Templates → Scoped API Keys** (`otp:read` / `email:read` for members; `user:write` is admin-only, with optional expiration). Avoid storing your account password in scripts. Fully backward-compatible with `genToken` JWTs via `Authorization: Bearer <token>`.

External scripts and automation tools can use the following endpoints (see [`apps/worker/src/services/public-api.ts`](apps/worker/src/services/public-api.ts)):

- `POST /api/public/genToken`: Pass `{ "email": "...", "password": "..." }` to get a 7-day Open API Token.
- `POST /api/public/emailList`: Pass `{ "token": "...", "toAddress": "...", "fromAddress": "...", "subject": "...", "limit": 20, "includeBody": false }` to query emails (supports `Authorization: Bearer <token>` header; `includeBody: false` skips bodies to reduce D1 read overhead).
- `POST /api/public/emailDetail`: Pass `{ "id": 123 }` (with `Authorization: Bearer <token>`) to fetch the full email body by ID.
- `POST /api/public/otp`: Pass `{ "toAddress": "...", "fromAddress": "..." }` (with `Authorization: Bearer <token>`) to fetch the latest OTP code.
- `POST /api/public/addUser`: Pass `{ "token": "...", "localPart": "...", "domain": "...", "password": "...", "name": "..." }` with an admin token to create user accounts.

---

## FAQ

- **Q: Do I need to redeploy when adding more domains (e.g. `.com`, `.xyz`, `.top`)?**  
  No. Add the new domain in **System Settings → Domains & Storage → Allowed Domains**, enable Email Routing Catch-All to `starry-mail` in Cloudflare, and verify it in Brevo.
- **Q: Can attachments work without an R2 bucket?**  
  Yes. Without R2, the system automatically runs in D1 small-attachment compatibility mode (≤ 700 KB per attachment).
- **Q: Why do external emails take 5–15 seconds to arrive?**  
  Third-party senders and Cloudflare Email Routing's anti-spam gateway take a few seconds to process; once delivered to the Worker, WebSocket pushes the email and OTP to your screen in real time.

---

## License

[MIT](./LICENSE)
