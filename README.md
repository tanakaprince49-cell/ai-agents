# gdeck ⚡

**Autonomous AI lead generation & outreach.** gdeck finds businesses showing live buying signals, verifies their emails, sends short personalized outreach you approve, and alerts you the moment a prospect replies with interest.

Live at **https://gdeck.org** → *replace with your deployed URL — see Domain below*.

> **Production-only build:** there is no demo mode, no mock providers, and no sample data. Real discovery requires a Serper key, the AI engine requires a Groq key (Gemini optional as automatic backup), and a password gate protects the dashboard.

---

## The agent team

gdeck runs as a small team of three scheduled agents that share your workspace
database. Two Vercel Cron ticks a day drive everything (Hobby-plan friendly):

```
                    ┌──────────────── Vercel Cron ─────────────────┐
                    │   08:00 UTC (morning)    17:00 UTC (evening) │
                    └───────────┬────────────────────┬─────────────┘
                                ▼                    ▼
                    ┌────────────────────┐   ┌────────────────────┐
                    │  /api/cron/morning │   │  /api/cron/evening │
                    └───────────┬────────┘   └─────────┬──────────┘
                                ▼                      ▼
   ┌────────────────────────────────────────────────────────────────┐
   │                     Agent run order (daily)                     │
   │                                                                 │
   │  morning:  Orchestrator → Competitor Research → Email Outreach  │
   │  evening:  Email Outreach → Orchestrator                        │
   └───────────────────────────────┬─────────────────────────────────┘
                                   ▼
                ┌────────────────────────────────────┐
                │   Workspace DB (shared state)      │
                │   campaigns · leads · messages ·   │
                │   mailboxes · agent run log (60)   │
                └────────────────────────────────────┘
```

| Agent | Responsibility | Schedule |
|---|---|---|
| **Orchestrator** | Writes the morning plan + evening summary shown on your dashboard | 08:00 & 17:00 UTC |
| **Competitor Research** | Daily web scan of the competitors you track in Settings — fresh mentions, launches, moves | 08:00 UTC |
| **Email Outreach** | Finds new prospects (Full Auto campaigns), verifies, scores, drafts, sends (max 3/day, business hours), ingests replies | 08:00 & 17:00 UTC |

Design notes:

- **Review mode vs Full Auto** — campaigns in Review mode are never touched by
  the automatic scan; you approve every draft. Switch any time in Settings.
- **Zero AI quota burn for ops** — the Orchestrator and Competitor Research
  agents are fully deterministic; AI calls are reserved for prospect scoring
  and email drafting.
- **Run history** — every agent run is appended to a rolling 60-entry log per
  workspace and surfaced in the dashboard "Your AI Team" card.
- **Safety gates are non-negotiable** — daily caps, business-hours windows,
  random send spacing, and bounce auto-pause apply in both modes.

---

## 1. Production setup (Vercel + Neon)

| Env var | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | Postgres (Neon) — auto-injected when the Neon integration is connected, or paste `POSTGRES_URL_NON_POOLING` |
| `GROQ_API_KEY` | ✅ | Free key: [console.groq.com](https://console.groq.com) — PRIMARY engine (huge free tier), model `openai/gpt-oss-120b` |
| `GEMINI_API_KEY` | ➖ | Free key: [aistudio.google.com/apikey](https://aistudio.google.com/apikey) — defaults to the latest fast model with automatic fallback across the model lineup |
| `SERPER_API_KEY` | ✅ | Free key (2,500 searches): [serper.dev](https://serper.dev) — powers real lead discovery |
| `APP_PASSWORD` | ✅ | Dashboard login gate (any long random string) |
| `APP_ENCRYPTION_KEY` | ✅ | AES-256-GCM key encrypting mailbox credentials (`openssl rand -hex 32`) |
| `APP_URL` | ✅ | `https://gdeck.org` — used in alert links |
| `CRON_SECRET` | ✅ | Protects Vercel Cron endpoints |
| `BUSINESS_TIMEZONE` | ➖ | e.g. `Africa/Harare` — business-hours sending window |
| `MAILBOX_DAILY_LIMIT` | ➖ | Per-mailbox daily cap (default `3`, hard max `3` — safe sending volume) |
| `MAX_BOUNCE_RATE_PERCENT` | ➖ | Auto-pause threshold (default `2`) |
| Alert channels | ➖ | `ALERT_EMAIL_TO`(+SMTP), `TELEGRAM_BOT_TOKEN`/`CHAT_ID`, `SLACK_WEBHOOK_URL`, `DISCORD_WEBHOOK_URL`, `GENERIC_WEBHOOK_URL` — or configure in Settings |

Create tables once: `DATABASE_URL="postgresql://…" npm run db:push:pg`

## 2. Connect a sending mailbox (one click)

**Settings → Sending Mailbox → Connect Gmail.** The same Google OAuth client used for
sign-in handles it — just add one more redirect URI in Google Cloud Console
(`APIs & Services → Credentials → your OAuth client`):

```
https://your-domain/api/mailboxes/gmail/callback   (plus http://localhost:3000/... for dev)
```

Google asks for `gmail.send` + `gmail.readonly` consent once; gdeck stores the refresh
token encrypted (AES-256-GCM) and then sends outreach and watches for replies from that
inbox automatically. No app passwords, no manual token juggling.

**Advanced:** an SMTP/IMAP form is available behind "Advanced: connect SMTP / IMAP instead"
(e.g. a dedicated outreach domain on Zoho/Google Workspace for volume).

## 2b. Account & data

**Settings → Danger Zone → Delete account** permanently erases the workspace and every
campaign, prospect, message, and mailbox, then signs you out. Signing in again starts
completely fresh.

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
   - Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` — sign-up is open to everyone by default. To run a private instance, optionally set `AUTH_ALLOWED_EMAILS=you@gmail.com,…`
   - Sign-in button appears automatically at `/login`; the flow verifies CSRF state, exchanges the code, checks the allowlist, and issues a 30-day HMAC-signed session cookie.
   - ⚠️ A Firebase **service account** JSON cannot perform user login — only an OAuth Client ID works. Never ship service-account keys in an app.
2. ~~Password gate~~ — the dashboard is Google sign-in only. (`APP_PASSWORD` is still honored by the middleware as a legacy gate but no login form is shown.)

Both paths mint the same HMAC-signed session cookie (verified in middleware, keyed by `APP_ENCRYPTION_KEY`).

Also: mailbox credentials are AES-256-GCM encrypted at rest; cron endpoints require `Authorization: Bearer <CRON_SECRET>`; AI prompts contain public business data only; warm up new mailboxes (10–15 emails/day for ~2 weeks).

## API surface

`/api/health` · `/api/onboarding/analyze` · `/api/campaigns` · `/api/discovery/run` · `/api/leads` · `/api/leads/[id]/action` · `/api/outreach/process` · `/api/replies/poll` · `/api/replies/simulate` *(demo only)* · `/api/alerts` · `/api/alerts/test` · `/api/settings` · `/api/billing/checkout|webhook`

## Stack

Next.js 14 (App Router) · TypeScript · Tailwind · Prisma (Postgres/SQLite) · `@google/genai` · Serper · cheerio · nodemailer + imapflow · google-auth-library · node-cron
