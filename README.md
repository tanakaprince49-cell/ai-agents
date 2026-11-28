# gdeck ⚡

**Autonomous AI lead generation & outreach.** gdeck finds businesses showing live buying signals, verifies their emails, sends short personalized outreach you approve, and alerts you the moment a prospect replies with interest.

Live at **https://gdeck.org** → *replace with your deployed URL — see Domain below*.

> **Production-only build:** there is no demo mode, no mock providers, and no sample data. Real discovery requires a Serper key, the AI engine requires a Gemini key, and a password gate protects the dashboard.

---

## 1. Production setup (Vercel + Neon)

| Env var | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | Postgres (Neon) — auto-injected when the Neon integration is connected, or paste `POSTGRES_URL_NON_POOLING` |
| `GEMINI_API_KEY` | ✅ | Free key: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) — model `gemini-flash-latest` (auto-fallback on 404) |
| `SERPER_API_KEY` | ✅ | Free key (2,500 searches): [serper.dev](https://serper.dev) — powers real lead discovery |
| `APP_PASSWORD` | ✅ | Dashboard login gate (any long random string) |
| `APP_ENCRYPTION_KEY` | ✅ | AES-256-GCM key encrypting mailbox credentials (`openssl rand -hex 32`) |
| `APP_URL` | ✅ | `https://gdeck.org` — used in alert links |
| `CRON_SECRET` | ✅ | Protects Vercel Cron endpoints |
| `BUSINESS_TIMEZONE` | ➖ | e.g. `Africa/Harare` — business-hours sending window |
| `MAILBOX_DAILY_LIMIT` | ➖ | Per-mailbox daily cap (default `35`) |
| `MAX_BOUNCE_RATE_PERCENT` | ➖ | Auto-pause threshold (default `2`) |
| Alert channels | ➖ | `ALERT_EMAIL_TO`(+SMTP), `TELEGRAM_BOT_TOKEN`/`CHAT_ID`, `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `GENERIC_WEBHOOK_URL` — or configure in Settings |

Create tables once: `DATABASE_URL="postgresql://…" npm run db:push:pg`

## 2. Connect a sending mailbox

gdeck sends through whatever mailbox you add in **Settings → Sending mailboxes**. Two proven paths:

### Path A — Gmail App Password via SMTP (fastest, recommended first)
1. Google account → Security → turn on **2-Step Verification**.
2. Search "**App passwords**" → create one (16 characters).
3. gdeck → Settings → Add mailbox → **SMTP**:
   - From email: your Gmail address (or a gdeck.org alias via Gmail "Send mail as")
   - SMTP host `smtp.gmail.com`, port `465`, user = your Gmail, password = the app password
   - IMAP host `imap.gmail.com`, port `993` (same credentials) — enables reply polling
4. Click **Test** → should return "SMTP ready".

### Path B — Gmail API (OAuth2)
1. [console.cloud.google.com](https://console.cloud.google.com) → enable **Gmail API**.
2. OAuth consent screen (External) → add scope `https://www.googleapis.com/auth/gmail.send`.
3. Credentials → **OAuth client ID** (Web application) → redirect URI `https://developers.google.com/oauthplayground`.
4. At [OAuth Playground](https://developers.google.com/oauthplayground) (gear → use your own credentials): authorize `gmail.send`, exchange code → copy the **refresh token**.
5. Set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_USER_EMAIL`, then add a **Gmail API** mailbox in Settings.

> ⚠️ A **Firebase service account key does NOT work** for Gmail sending — it only grants Firebase APIs. Delete any service-account keys you don't use.
>
> **To send from your own domain** (e.g. `you@gdeck.org`) with a personal Gmail: Gmail → Settings → Accounts → "Send mail as" → add the domain address (verify via the forwarding code or SMTP credentials from your domain's mail host). For best deliverability at volume, a dedicated outreach domain on Zoho/Google Workspace is the standard move.

## 3. How the pipeline runs

| Stage | What it does | Guardrails |
|---|---|---|
| **0. Onboarding** | 5-step questionnaire (business → offer → ideal customer → sending mode → review & launch) builds the campaign with an AI-extracted buyer profile and editable search queries | — |
| **1. Discovery** | Serper search (6–8 AI-generated buying-signal queries) → cheerio scrape of each candidate site (emails, socials, trigger evidence) → **batch-scored 5–10 per Gemini call** → dedupe by domain/email → only qualified leads saved | monthly quota, dedupe, suppression list |
| **2. Verification** | syntax → role/disposable filter → **DNS MX** lookup → suppression check | invalid/risky leads never enter the send queue |
| **3. Outreach** | Gemini drafts **<120 words** (hook = exact scraped trigger, 1–2 sentence body, low-friction CTA, opt-out line) → Approval or Autopilot mode → Gmail API / SMTP / Sandbox transports | per-mailbox daily cap, business-hours window (timezone-aware), randomized jitter, **2% bounce auto-pause** |
| **4. Replies & alerts** | IMAP/Gmail polling matches replies to threads → Gemini classifies 5 intents (`POSITIVE_INTEREST`, `OBJECTION_OR_QUESTION`, `TIMING_LATER`, `UNSUBSCRIBE_OPT_OUT`, `BOUNCE_OR_OOO`) → opt-outs suppressed instantly, pending sends cancelled → **instant owner alert** with lead, fit score, buying trigger, full transcript, suggested reply, 15-minute speed-to-lead | in-app + email + Telegram + Slack + Discord + generic webhook |

**Free-tier AI engineering:** DB-backed RPM/RPD limiter shared across server+worker (`GEMINI_RPM_LIMIT`=10/min, `GEMINI_RPD_LIMIT`=1000/day), exponential backoff on 429, batched calls, no sensitive data in prompts, and an automatic **model fallback chain** when Google retires a model.

## 4. Deployment topology

**Vercel (this repo ships `vercel.json`):**
- Build: `npm run build:pg` (generates Prisma client against the Postgres schema)
- Crons: `GET /api/replies/poll` + `GET /api/outreach/process` (Hobby = daily; on **Pro** change both schedules in `vercel.json` to `"*/5 * * * *"` for real speed-to-lead)
- All pipeline actions are also clickable in the dashboard at any time

**VPS / single container (alternative):** `npm run build && npm run start` + `npm run worker` (node-cron every `WORKER_INTERVAL_MINUTES`), SQLite or Postgres both fine.

## 5. Local development

```bash
npm install
npm run db:push && npm run db:seed   # SQLite; seed bootstraps the workspace only
npm run dev                           # http://localhost:3000
```
Local development uses the same production code path — you need real `GEMINI_API_KEY` and `SERPER_API_KEY` keys (both free) for discovery and drafting. The seed never creates sample campaigns, leads, or mailboxes.

## 6. Domain (gdeck.org) → *update*

1. Vercel → Project → Settings → Domains → add `gdeck.org`:
   - Apex: `A` record → `76.76.21.21`
   - `www`: `CNAME` → `cname.vercel-dns.com`
2. Set `APP_URL=https://gdeck.org` and redeploy.

## 7. Security model

**Dashboard access** — configure one or both in the environment:
1. **Google sign-in ("Sign in with Google")** — create an **OAuth 2.0 Client ID (Web application)**:
   - Google Cloud Console → *APIs & Services → Credentials → Create Credentials → OAuth client ID* → Web application
   - Authorized redirect URI: `https://gdeck.org/api/auth/google/callback` (plus `http://localhost:3000/api/auth/google/callback` for dev)
   - Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `AUTH_ALLOWED_EMAILS=you@gmail.com` (fail-closed allowlist)
   - Sign-in button appears automatically at `/login`; the flow verifies CSRF state, exchanges the code, checks the allowlist, and issues a 30-day HMAC-signed session cookie.
   - ⚠️ A Firebase **service account** JSON cannot perform user login — only an OAuth Client ID works. Never ship service-account keys in an app.
2. **Password gate** — set `APP_PASSWORD`; a password form shows at `/login`.

Both paths mint the same HMAC-signed session cookie (verified in middleware, keyed by `APP_ENCRYPTION_KEY`).

Also: mailbox credentials are AES-256-GCM encrypted at rest; cron endpoints require `Authorization: Bearer <CRON_SECRET>`; AI prompts contain public business data only; warm up new mailboxes (10–15 emails/day for ~2 weeks).

## API surface

`/api/health` · `/api/onboarding/analyze` · `/api/campaigns` · `/api/discovery/run` · `/api/leads` · `/api/leads/[id]/action` · `/api/outreach/process` · `/api/replies/poll` · `/api/replies/simulate` *(demo only)* · `/api/alerts` · `/api/alerts/test` · `/api/settings` · `/api/billing/checkout|webhook`

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind · Prisma (Postgres/SQLite) · `@google/genai` · Serper · cheerio · nodemailer + imapflow · google-auth-library · node-cron
