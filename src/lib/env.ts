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
  appUrl: str("APP_URL", "http://localhost:3000"),
  demoMode: bool("DEMO_MODE", true),

  // AI engine
  aiProvider: str("AI_PROVIDER") as "" | "gemini" | "mock",
  geminiApiKey: str("GEMINI_API_KEY"),
  geminiModel: str("GEMINI_MODEL", "gemini-2.5-flash"),
  geminiRpmLimit: Math.max(1, num("GEMINI_RPM_LIMIT", 10)),
  geminiRpdLimit: Math.max(1, num("GEMINI_RPD_LIMIT", 1000)),
  qualifyThreshold: num("QUALIFY_THRESHOLD", 65),

  // Lead discovery
  leadSearchProvider: str("LEAD_SEARCH_PROVIDER", "auto"),
  serperApiKey: str("SERPER_API_KEY"),

  // Sending safety
  mailboxDailyLimitDefault: num("MAILBOX_DAILY_LIMIT", 35),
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
    smtpFrom: str("ALERT_SMTP_FROM", "alerts@leadpulse.local"),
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

/** Resolve which AI provider to use. Falls back to the offline mock provider
 *  whenever no Gemini key is configured, so the app always works. */
export function resolveAiProviderName(): "gemini" | "mock" {
  if (env.aiProvider === "mock") return "mock";
  if (env.aiProvider === "gemini") return env.geminiApiKey ? "gemini" : "mock";
  return env.geminiApiKey ? "gemini" : "mock";
}
