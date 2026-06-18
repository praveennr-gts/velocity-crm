function num(key: string, def: number): number {
  return process.env[key] ? parseInt(process.env[key]!, 10) : def;
}

export const config = {
  port: num('PORT', 3001),
  env: process.env['NODE_ENV'] ?? 'development',
  isDev: (process.env['NODE_ENV'] ?? 'development') !== 'production',

  db: {
    connectionString: process.env['DATABASE_URL'] ?? 'postgresql://postgres:postgres@localhost:5432/velocity',
    max: num('DB_POOL_MAX', 10),
  },

  twilio: {
    accountSid:  process.env['TWILIO_ACCOUNT_SID'] ?? '',
    authToken:   process.env['TWILIO_AUTH_TOKEN'] ?? '',
    fromNumber:  process.env['TWILIO_FROM_NUMBER'] ?? '',
  },

  notification: {
    smtpConfigId: num('NOTIFICATION_SMTP_CONFIG_ID', 1),
    redirectEmail: process.env['REDIRECT_EMAIL_ADDRESS'] ?? 'dev@gabriels.net',
  },

  worker: {
    mailQueuePollMs:         num('MAIL_QUEUE_POLL_MS',         5_000),
    smsQueuePollMs:          num('SMS_QUEUE_POLL_MS',          10_000),
    notificationQueuePollMs: num('NOTIFICATION_QUEUE_POLL_MS', 5_000),
    dripQueuePollMs:         num('DRIP_QUEUE_POLL_MS',         10_000),
    maxEmailsPerBatch:       num('MAX_EMAILS_PER_BATCH',       10),
    maxSmsPerBatch:          num('MAX_SMS_PER_BATCH',          20),
  },

  crm: {
    apiUrl:      process.env['CRM_API_URL'] ?? 'http://localhost:3000',
    internalToken: process.env['CRM_INTERNAL_TOKEN'] ?? '',
  },

  sendgrid: {
    apiKey:    process.env['SENDGRID_API_KEY'] ?? '',
    fromEmail: process.env['SENDGRID_FROM_EMAIL'] ?? 'crm@suite.gabriels.ai',
    fromName:  process.env['SENDGRID_FROM_NAME'] ?? 'Velocity CRM',
  },

  emailOutbox: {
    pollMs:    num('EMAIL_OUTBOX_POLL_MS', 5_000),
    batchSize: num('EMAIL_OUTBOX_BATCH',   10),
  },

  urlShortener: process.env['URL_SHORTENER_ENDPOINT'] ?? '',
  logLevel:     process.env['LOG_LEVEL'] ?? 'info',
} as const;

export type Config = typeof config;
