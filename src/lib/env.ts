function str(key: string, def = ""): string {
  const v = process.env[key];
  return v === undefined || v === "" ? def : v;
}

function num(key: string, def: number): number {
  const v = Number(process.env[key]);
  return Number.isFinite(v) ? v : def;
}

function bool(key: string, def: boolean): boolean {
  const v = process.env[key];
  if (v === undefined || v === "") return def;
  return ["1", "true", "yes", "on"].includes(v.toLowerCase());
}

export const env = {
  appUrl: str("APP_URL", "https://gdeck.org"),

  // AI engine (Gemini — production only)
  freeMonthlyQuota: num("FREE_MONTHLY_QUOTA", 1000),
  googleClientId: str("GOOGLE_CLIENT_ID"),
  googleClientSecret: str("GOOGLE_CLIENT_SECRET"),
  groqApiKey: str("GROQ_API_KEY"),
  groqModel: str("GROQ_MODEL", "openai/gpt-oss-120b"),
  geminiApiKey: str("GEMINI_API_KEY"),
  geminiModel: str("GEMINI_MODEL", "gemini-4-hydrogen"),
  geminiRpmLimit: Math.max(1, num("GEMINI_RPM_LIMIT", 10)),
  // Matches the REAL free-tier daily quota (observed: 20 req/day). Raise via
  // env only after upgrading the Google AI Studio plan — guessing high here
  // is how tokens get wasted hammering a wall.
  geminiRpdLimit: Math.max(1, num("GEMINI_RPD_LIMIT", 20)),
  // Fair-share cap so one workspace can't eat the whole project's daily
  // quota (the Gemini key is shared across all workspaces).
  geminiWorkspaceDailyCap: Math.max(1, num("GEMINI_WORKSPACE_DAILY_CAP", 8)),
  qualifyThreshold: num("QUALIFY_THRESHOLD", 65),

  // Lead discovery
  leadSearchProvider: str("LEAD_SEARCH_PROVIDER", "auto"),
  serperApiKey: str("SERPER_API_KEY"),

  // Sending safety
  // Safe recommended default — used only when the user hasn't chosen a
  // daily limit in Settings. 3/day is safe from volume-based spam triggers
  // even on a fresh Gmail mailbox.
  mailboxDailyLimitDefault: num("MAILBOX_DAILY_LIMIT", 3),
  // Hard anti-spam ceiling — no mailbox may send more than this per day,
  // regardless of per-mailbox or workspace settings. Raise only via env.
  // Users may self-select 1–15 in Settings; 15 is the absolute max.
  maxMailboxDailyLimit: Math.max(1, num("MAX_MAILBOX_DAILY_LIMIT", 15)),
  businessHoursStart: num("BUSINESS_HOURS_START", 9),
  businessHoursEnd: num("BUSINESS_HOURS_END", 17),
  businessTimezone: str("BUSINESS_TIMEZONE"),
  sendJitterSecondsMin: num("SEND_JITTER_SECONDS_MIN", 45),
  sendJitterSecondsMax: num("SEND_JITTER_SECONDS_MAX", 240),
  maxBounceRatePercent: num("MAX_BOUNCE_RATE_PERCENT", 2),
  bounceMinSample: num("BOUNCE_MIN_SAMPLE", 10),

  // Security
  encryptionKey: str("APP_ENCRYPTION_KEY", "dev-only-insecure-key"),

  gmail: {
    clientId: str("GMAIL_CLIENT_ID"),
    clientSecret: str("GMAIL_CLIENT_SECRET"),
    refreshToken: str("GMAIL_REFRESH_TOKEN"),
    userEmail: str("GMAIL_USER_EMAIL"),
  },
  smtp: {
    host: str("SMTP_HOST"),
    port: num("SMTP_PORT", 587),
    user: str("SMTP_USER"),
    pass: str("SMTP_PASS"),
    from: str("SMTP_FROM"),
  },
  imap: {
    host: str("IMAP_HOST"),
    port: num("IMAP_PORT", 993),
    user: str("IMAP_USER"),
    pass: str("IMAP_PASS"),
    tls: bool("IMAP_TLS", true),
  },
  alerts: {
    emailTo: str("ALERT_EMAIL_TO"),
    smtpHost: str("ALERT_SMTP_HOST"),
    smtpPort: num("ALERT_SMTP_PORT", 587),
    smtpUser: str("ALERT_SMTP_USER"),
    smtpPass: str("ALERT_SMTP_PASS"),
    smtpFrom: str("ALERT_SMTP_FROM", "alerts@gdeck.org"),
    telegramBotToken: str("TELEGRAM_BOT_TOKEN"),
    telegramChatId: str("TELEGRAM_CHAT_ID"),
    slackWebhookUrl: str("SLACK_WEBHOOK_URL"),
    discordWebhookUrl: str("DISCORD_WEBHOOK_URL"),
    genericWebhookUrl: str("GENERIC_WEBHOOK_URL"),
  },
  stripe: {
    secretKey: str("STRIPE_SECRET_KEY"),
    priceId: str("STRIPE_PRICE_ID"),
    webhookSecret: str("STRIPE_WEBHOOK_SECRET"),
  },
  workerIntervalMinutes: Math.max(1, num("WORKER_INTERVAL_MINUTES", 5)),
};
