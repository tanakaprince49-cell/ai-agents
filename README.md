# LeadPulse AI ⚡

**Autonomous AI Lead Generation & Outreach SaaS** — find customers automatically, reach out safely, and get instant alerts when a prospect replies with interest.

Built to run on a **$0 budget**: the entire AI engine runs on the **Gemini API free tier** (with a deterministic offline **Mock AI** fallback so everything works with *zero* API keys), SQLite storage, and a sandbox mail transport by default.

---

## 🚀 Run locally in under 5 minutes

```bash
# 1. Install (also generates the Prisma client)
npm install

# 2. Create the SQLite database
npm run db:push

# 3. Seed the default workspace + demo data
npm run db:seed

# 4a. Start the dashboard (one terminal)
npm run dev

# 4b. Start the background worker (second terminal — optional, everything is also clickable in the UI)
npm run worker
```

Open **http://localhost:3000** → you land in **Demo Mode** (`DEMO_MODE=true`):

- a seeded campaign with realistic prospects at every pipeline stage,
- sandbox sending (no real emails ever leave your machine),
- a **⚡ Simulate Positive Reply** button on the dashboard that runs the full
  reply → Gemini-style classification → instant owner alert flow end-to-end.

> Add your free Gemini key to `.env` (`GEMINI_API_KEY=…`) at any time to switch
> from Mock AI to real `gemini-2.5-flash` calls — no code changes. Get a key at
> [aistudio.google.com/apikey](https://aistudio.google.com/apikey).

---

## 🧭 The 4-stage pipeline

| Stage | What it does | Where |
|---|---|---|
| **1. Discovery** | Owner pastes their URL → AI scrapes it, extracts offer + ICP + 6–8 **buying-signal search queries** → pluggable `LeadSearchProvider` (mock / Serper) finds candidates → `cheerio` scraper pulls emails, socials, trigger evidence → **5–10 prospects batch-scored per single Gemini call** → only qualified leads saved (deduped by domain/email) | `src/lib/pipeline/discovery.ts`, `src/lib/leads/` |
| **2. Verification gate** | syntax → role/disposable filter → DNS **MX** lookup → global **suppression list**. Then per-mailbox daily caps (default 35), business-hours window, randomized jitter, bounce-rate **auto-pause above 2%**, and Approval vs Autopilot mode | `src/lib/verify/verify.ts`, `src/lib/pipeline/safety.ts` |
| **3. Outreach** | Gemini drafts each email **< 120 words** (hook = the exact scraped trigger, 1–2 sentence body, low-friction CTA, opt-out line) behind the `MailTransport` abstraction: **Gmail API** (OAuth2 + threading), **SMTP/IMAP** (`nodemailer` + `imapflow`), **Sandbox** | `src/lib/pipeline/outreach.ts`, `src/lib/mail/` |
| **4. Replies & alerts** | Inbox polling (or Demo simulation) matches replies to threads → Gemini structured JSON classifies 5 intents → opt-outs/bounces suppressed instantly, pending sends cancelled → **POSITIVE_INTEREST fires instant alerts** (in-app, email, Telegram, Slack, Discord, generic webhook) with the lead, fit score, buying trigger, full transcript, suggested reply, and a 15-minute speed-to-lead indicator | `src/lib/pipeline/replies.ts`, `src/lib/inbox/poller.ts`, `src/lib/alerts/dispatcher.ts` |

### Free-tier rate-limit engineering

`src/lib/ai/` wraps **every** LLM call behind one `AIProvider` interface:

- **DB-backed token bucket** shared between the web server and worker (`GEMINI_RPM_LIMIT`, default 10/min; `GEMINI_RPD_LIMIT`, default 1000/day) — usage is tracked in `AIUsageLog`.
- **Exponential backoff** (2s→32s) on `HTTP 429 / RESOURCE_EXHAUSTED`.
- **Batching**: scoring = 5–10 prospects/call, drafting = 5 emails/call.
- **Privacy**: prompts only ever contain public website data — never passwords, tokens, or mailbox credentials (those are AES-256-GCM encrypted at rest).
- **1-line provider swap**: `AI_PROVIDER=gemini|mock` (auto-detected), `GEMINI_MODEL=gemini-2.5-flash|…`.

---

## 🖥 UI

| Route | Purpose |
|---|---|
| `/onboarding` | 3-step wizard: paste URL → review/edit AI offer, ICP & queries → run first discovery |
| `/dashboard` | Leads found, emails today vs cap, bounce-rate health, Gemini quota meter, hot-alert banner |
| `/leads` | Approval queue: signals, verification badges, AI drafts (edit/approve/send), “Run Discovery Now” |
| `/alerts` | Hot leads: full thread transcript, signal card, 1-click copy suggested reply, webhook test |
| `/settings` | Mailboxes (Gmail/SMTP/Sandbox), alert webhooks, AI usage, $29/mo Starter plan card |

API: `/api/onboarding/analyze`, `/api/campaigns`, `/api/discovery/run`, `/api/leads/:id/action`,
`/api/outreach/process`, `/api/replies/poll|simulate`, `/api/alerts(/test|/:id/ack)`,
`/api/settings(/mailboxes)`, `/api/billing/checkout|webhook`, `/api/health`.

---

## ⚙️ Key environment variables

See [`.env.example`](./.env.example) for the full annotated list. Highlights:

| Variable | Default | Meaning |
|---|---|---|
| `DEMO_MODE` | `true` | Mock leads + sandbox sending + reply simulator. Set `false` to go live. |
| `GEMINI_API_KEY` | *(empty)* | Empty ⇒ Mock AI (offline). Set ⇒ real Gemini calls. |
| `GEMINI_RPM_LIMIT` / `GEMINI_RPD_LIMIT` | `10` / `1000` | Free-tier guards. |
| `MAILBOX_DAILY_LIMIT` | `35` | Per-mailbox safe daily cap. |
| `MAX_BOUNCE_RATE_PERCENT` | `2` | Campaign auto-pause threshold. |
| `LEAD_SEARCH_PROVIDER` | `auto` | `auto` = Serper if `SERPER_API_KEY` set, else mock. |
| `DATABASE_URL` | `file:./dev.db` | Switch to Postgres/Supabase by changing `prisma/schema.prisma` provider + this URL. |

## 💳 Billing

`/api/billing/checkout` + `/api/billing/webhook` are working placeholders: add
`STRIPE_SECRET_KEY` + `STRIPE_PRICE_ID` (+ `STRIPE_WEBHOOK_SECRET`) for real
Stripe Checkout; in Demo Mode the $29 Starter upgrade is simulated locally so the
flow is testable for free.

## 📦 Deploying (single container)

1. Set `DEMO_MODE=false`, add a real mailbox (Gmail OAuth or SMTP) and alerts in Settings.
2. Use any Postgres/Supabase URL, set provider `"postgresql"` in `prisma/schema.prisma`.
3. `npm run build && npm run start` for the app and `npm run worker` for the scheduler
   (same container or a second service; Railway/Render/Fly both work).
4. Warm up new mailboxes: keep caps low (10–15/day) for 2 weeks before raising toward 35–40.

## 🧱 Built with

Next.js 14 (App Router) · TypeScript · Tailwind CSS · Prisma + SQLite ·
`@google/genai` (Gemini free tier) · `cheerio` · `nodemailer` + `imapflow` ·
`node-cron` · `google-auth-library`
