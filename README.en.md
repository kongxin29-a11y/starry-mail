<div align="center">

# StarryMail

![Cloudflare](https://img.shields.io/badge/Cloudflare-F38020?style=flat&logo=cloudflare&logoColor=white)
![Release](https://img.shields.io/badge/release-v1.2.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)

[简体中文](./README.md) | **English**

An all-in-one **Apple Liquid Glass** multi-domain email platform built on **Cloudflare's full-stack serverless architecture**.  
With just one domain hosted on Cloudflare, you can build a complete email workspace with zero standalone server cost—featuring real-time push, automatic OTP extraction, R2 large attachment streaming, RBAC permission groups, instant 8-language switching, bilingual translation, and security audit logs.

</div>

---

## Key Highlights

- **Zero Standalone Server Cost**: Runs entirely on Cloudflare Workers + D1 + Durable Objects + Email Routing, with built-in automatic schema initialization (`ensureSchema` / `ensureSeeded`) on first visit—no manual SQL import needed.
- **Authentic Liquid Glass 3-Column Desktop Workspace**:
  - Switch freely between translucent Ice Silver Light Mode and Aurora Dark Mode, with multi-level local caching for instant page and list loading.
  - **0ms Instant Alias Minting**: Press Enter after typing a prefix or click the lightning icon to generate an address, add it to your identity pool, and copy it to your clipboard immediately. Supports tag grouping, color badges, pin sorting, pause receiving, and batch delete.
  - Responsive mobile bottom navigation and PWA installation support.
- **Full-Featured Mail & Attachment Engine**:
  - **Inbound**: Native MIME parsing via Cloudflare Email Routing Catch-All + `postal-mime` (plain text, HTML, inline resources, attachments), plus zero-quota internal delivery between users.
  - **Outbound**: Powered by **Brevo Transactional API** with multi-API-key automatic failover, one-click concurrent key/plan/quota diagnostics, Standard Batch and **Brevo Individual Send**, Markdown/Rich-Text dual editor, local & cloud reply templates, personal signature, and Enter-to-send.
  - **Attachments & Export**: Supports **Cloudflare R2** object storage (auto-falls back to D1 ≤ 700 KB compatibility mode when R2 is not bound); instant inline preview for images/PDF/audio/video/text; export emails as **`.eml` / Word (`.doc`) / PDF**.
- **Durable Objects WebSocket Real-Time Push**: Real-time delivery of incoming emails and outbound status updates (Brevo Webhook) with gentle notification chimes and automatic delta sync on reconnect.
- **OTP Vault**: Automatically extracts numeric/alphanumeric verification codes from inbound mail (excluding Trash & Spam), with a dedicated OTP view, top quick-copy pill, used-status toggle, and browser desktop notifications.
- **Instant 8-Language UI & Bilingual Translation**:
  - Native support for **简体中文 / 繁體中文 / English / 日本語 / 한국어 / Deutsch / Français / Español** across all menus, settings, localized audit log geo-locations, relative timestamps, and error messages.
  - Built-in bilingual email translation (Bilingual / Translation-only / Original toggle).
- **Enterprise-Grade Security, Audit & Fine-Grained RBAC**:
  - **Single Super Admin** protection, multi-tab concurrent login for different accounts, custom avatar crop/upload, **TOTP 2FA**, one-time recovery codes, and force-logout across all devices.
  - **Setup Check & DNS Diagnostics**: Built-in one-click check for environment variables, D1/R2/Durable Objects bindings, and MX/SPF/DMARC DNS records.
  - **RBAC Role Groups**: Per-role allowed domains, sender blacklist regex/patterns, alias limits, send quotas (Unlimited / Daily / Total / Internal-only / Disabled), and 8 granular permission switches.
  - **Cloudflare Turnstile 3-Mode Verification**: Independent policies for Sign Up / Sign In / Mint Alias (Enabled / Disabled / IP-threshold Rule).
  - **Security Audit Logs**: Records logins, failed attempts, alias mint/delete, mail send, password changes, and config updates with client IP, localized geo-location (8 languages), and device/browser summary.
  - **External Image Privacy & Personal Rules**: Block or allow external images on demand (via `/api/proxy/image`), plus custom auto-filter rules (Mark Read / Star / Move to Trash / Mark Spam).
- **External Notifications & Open API**: Push new emails and OTPs to **Telegram Bot**, **Custom Webhook**, or **Auto Email Forwarding** (All / Rule-based), plus Open API endpoints for automation scripts.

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
│   │       ├── components/     # 3-column workspace, reading modal, composer, settings, setup check, audit logs
│   │       │   └── settings/   # 6 standalone settings tabs (Personal, Analysis, Users, Permissions, Invites, System)
│   │       └── lib/            # API client, DOMPurify sanitizer, 8-language dictionaries, audio/cache utils
│   └── worker/                 # Cloudflare Worker backend + static asset hosting
│       ├── scripts/            # prepare-wrangler.mjs (injects D1 ID / Worker name at deploy time)
│       ├── src/
│       │   ├── db/             # schema.ts (auto-create/migrate), seed.ts (admin & default settings)
│       │   ├── lib/            # JWT/PBKDF2/TOTP crypto, Brevo client, Realtime Durable Object
│       │   ├── routes/         # api.ts entry + auth/aliases/emails/me/admin/public-api/health sub-routers
│       │   └── services/       # inbound/outbound mail, aliases, RBAC, audit logs, translate, Turnstile, push
│       └── test/               # SQLite D1 test stub & Vitest integration tests (21 core cases)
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
| `BREVO_WEBHOOK_SECRET` | **Secret** | ⭕ | Optional Brevo Webhook verification secret |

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
5. *(Optional)* To receive real-time delivery/open status in Sent, add `https://your-domain/api/webhooks/brevo` under Brevo **Transactional → Settings → Webhooks**.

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
```

---

## Open API Quick Reference

> **Recommended: Scoped API Keys (`sm_live_...`)**  
> Create least-privilege, revocable keys under **Personal Settings → Rules & Templates → Scoped API Keys** (choose `otp:read` / `email:read` / `user:write` scopes and optional expiration). Avoid storing your account password in scripts. Fully backward-compatible with `genToken` JWTs via `Authorization: Bearer <token>`.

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
