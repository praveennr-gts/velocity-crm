/**
 * Portfolio service Drizzle schema. Mirrors db/migrations/0001_portfolio_init.sql.
 * Source of truth for the SQL remains the migration files — this schema only
 * describes the shape so the ORM can produce type-safe queries. When the schema
 * changes, update BOTH the migration file AND this file in lockstep.
 *
 * Convention: snake_case in the database, camelCase in TypeScript.
 *
 * Connected via portfolio/db/client.ts using PORTFOLIO_DATABASE_URL.
 * Mirrors the crm/api/src/db/schema.ts pattern.
 */
import { pgTable, uuid, text, integer, timestamp, boolean, jsonb } from 'drizzle-orm/pg-core';

// ── Helpers ───────────────────────────────────────────────────────
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const deletedAt = () => timestamp('deleted_at', { withTimezone: true });

// ── portfolio_sites ───────────────────────────────────────────────
// Registry of broker / agent / property websites that use Portfolio.
// agent_id is a logical FK to the CRM agents table — not enforced here
// because the CRM and Portfolio databases may eventually live on different
// Postgres servers.
export const portfolioSites = pgTable('portfolio_sites', {
  id:          uuid('id').primaryKey().defaultRandom(),
  domain:      text('domain').notNull().unique(),
  displayName: text('display_name').notNull(),
  agentId:     uuid('agent_id').notNull(),
  siteType:    text('site_type').notNull(),       // 'broker' | 'agent' | 'property'
  active:      boolean('active').notNull().default(true),
  createdAt:   createdAt(),
  updatedAt:   updatedAt(),
});

// ── portfolio_users ───────────────────────────────────────────────
// Visitor identities. One row per (email, source_site_id) pair — a person
// who registers on broker-a.com AND broker-b.com has two rows here.
//
// Auth supports both email/password and OAuth. The two paths use different
// columns; both can coexist for the same user (registered with email/pw,
// later linked their Google account).
export const portfolioUsers = pgTable('portfolio_users', {
  id:                       uuid('id').primaryKey().defaultRandom(),
  sourceSiteId:             uuid('source_site_id').notNull().references(() => portfolioSites.id),

  // Identity
  email:                    text('email').notNull(),
  emailNormalized:          text('email_normalized').notNull(),
  name:                     text('name'),
  phone:                    text('phone'),

  // Email/password auth
  passwordHash:             text('password_hash'),
  emailVerifiedAt:          timestamp('email_verified_at', { withTimezone: true }),
  emailVerifyToken:         text('email_verify_token'),
  passwordResetToken:       text('password_reset_token'),
  passwordResetExpiresAt:   timestamp('password_reset_expires_at', { withTimezone: true }),

  // Magic link / passwordless auth (issued by /chat-leads, consumed by
  // /users/verify). See migration 0004_magic_link_tokens.sql.
  magicLinkToken:           text('magic_link_token'),
  magicLinkExpiresAt:       timestamp('magic_link_expires_at', { withTimezone: true }),
  magicLinkAttempts:        integer('magic_link_attempts').notNull().default(0),

  // OAuth auth (mutually compatible with email/password)
  oauthProvider:            text('oauth_provider'),  // 'google' | 'facebook' | 'apple' | null
  oauthSubject:             text('oauth_subject'),

  // Preferences / opt-ins
  optInMarketing:           boolean('opt_in_marketing').notNull().default(false),
  optInAlerts:              boolean('opt_in_alerts').notNull().default(true),
  preferences:              jsonb('preferences').notNull().default({}),

  // Lifecycle
  registeredAt:             timestamp('registered_at', { withTimezone: true }).notNull().defaultNow(),
  lastActiveAt:             timestamp('last_active_at', { withTimezone: true }),
  deletedAt:                deletedAt(),
  createdAt:                createdAt(),
  updatedAt:                updatedAt(),
});

// ── portfolio_accounts ────────────────────────────────────────────
// Shared workspace ("household" / search group). v1 ships as 1:1 with users
// (each registration auto-creates an account). v2 adds the multi-member
// invite flow without schema changes.
export const portfolioAccounts = pgTable('portfolio_accounts', {
  id:             uuid('id').primaryKey().defaultRandom(),
  sourceSiteId:   uuid('source_site_id').notNull().references(() => portfolioSites.id),
  agentId:        uuid('agent_id').notNull(),                      // CRM agents.id (logical FK)
  primaryUserId:  uuid('primary_user_id').notNull().references(() => portfolioUsers.id),
  name:           text('name'),                                    // optional: "Smith Family"
  createdAt:      createdAt(),
  updatedAt:      updatedAt(),
  deletedAt:      deletedAt(),
});

// ── portfolio_account_members ────────────────────────────────────
// Many-to-many: users belong to accounts. Composite primary key
// (account_id, user_id) is enforced at the SQL level via the migration.
// Drizzle's primary-key declaration is not surfaced here because Drizzle's
// pgTable() helper expresses composite PKs via a callback we can add later
// if we need; for app-level queries we always include both columns.
export const portfolioAccountMembers = pgTable('portfolio_account_members', {
  accountId:    uuid('account_id').notNull().references(() => portfolioAccounts.id, { onDelete: 'cascade' }),
  userId:       uuid('user_id').notNull().references(() => portfolioUsers.id, { onDelete: 'cascade' }),
  role:         text('role').notNull().default('member'),    // 'primary' | 'member'
  addedAt:      timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
  removedAt:    timestamp('removed_at', { withTimezone: true }),
});

// ── saved_searches ────────────────────────────────────────────────
// Visitor- or agent-created search criteria. Criteria as JSONB; Portfolio
// doesn't interpret the criteria — it just stores them. ElasticSearch
// executes them when the visitor opens the search or when alerts fire.
//
// Source attribution: exactly one of created_by_user_id / created_by_agent_id
// is non-null. CHECK constraint enforced at the SQL level.
export const savedSearches = pgTable('saved_searches', {
  id:                 uuid('id').primaryKey().defaultRandom(),
  accountId:          uuid('account_id').notNull().references(() => portfolioAccounts.id, { onDelete: 'cascade' }),
  name:               text('name').notNull(),
  criteria:           jsonb('criteria').notNull(),
  alertFrequency:     text('alert_frequency').notNull().default('off'),  // 'instant' | 'daily' | 'weekly' | 'off'

  // Source attribution (XOR, enforced at SQL level)
  createdByUserId:    uuid('created_by_user_id').references(() => portfolioUsers.id),
  createdByAgentId:   uuid('created_by_agent_id'),                       // CRM agents.id (logical FK)
  source:             text('source').notNull(),                          // 'visitor' | 'agent_suggestion'

  // Lifecycle
  lastRunAt:          timestamp('last_run_at', { withTimezone: true }),
  lastMatchCount:     integer('last_match_count'),
  archivedAt:         timestamp('archived_at', { withTimezone: true }),
  deletedAt:          deletedAt(),
  createdAt:          createdAt(),
  updatedAt:          updatedAt(),
});

// ── saved_listings ────────────────────────────────────────────────
// Visitor- or agent-saved listing references. Stores ONLY listing_id (MLS
// reference); actual listing data lives in ElasticSearch.
//
// status drives the agent's view in the CRM Portfolio tab. Re-saving toggles
// status, doesn't dupe (unique index on (account_id, listing_id) at SQL).
export const savedListings = pgTable('saved_listings', {
  id:                       uuid('id').primaryKey().defaultRandom(),
  accountId:                uuid('account_id').notNull().references(() => portfolioAccounts.id, { onDelete: 'cascade' }),
  listingId:                text('listing_id').notNull(),                 // MLS provider id
  status:                   text('status').notNull(),                     // see SQL CHECK
  notes:                    text('notes'),

  // Source attribution
  createdByUserId:          uuid('created_by_user_id').references(() => portfolioUsers.id),
  createdByAgentId:         uuid('created_by_agent_id'),                  // CRM agents.id
  source:                   text('source').notNull(),                     // 'visitor' | 'agent_suggestion'

  // Status transition audit
  statusChangedAt:          timestamp('status_changed_at', { withTimezone: true }).notNull().defaultNow(),
  statusChangedByUserId:    uuid('status_changed_by_user_id').references(() => portfolioUsers.id),
  statusChangedByAgentId:   uuid('status_changed_by_agent_id'),

  deletedAt:                deletedAt(),
  createdAt:                createdAt(),
  updatedAt:                updatedAt(),
});

// ── listing_messages ──────────────────────────────────────────────
// Per-listing visitor ↔ agent comment threads. One thread per (account,
// listing). Author XOR (visitor or agent). read_at tracks when the OTHER
// party saw this message.
export const listingMessages = pgTable('listing_messages', {
  id:               uuid('id').primaryKey().defaultRandom(),
  accountId:        uuid('account_id').notNull().references(() => portfolioAccounts.id, { onDelete: 'cascade' }),
  // NULL = direct thread (no listing context). NOT NULL = per-listing
  // thread. See migration 0005_messages_listing_optional.sql.
  listingId:        text('listing_id'),

  body:             text('body').notNull(),
  authorUserId:     uuid('author_user_id').references(() => portfolioUsers.id),
  authorAgentId:    uuid('author_agent_id'),                              // CRM agents.id

  readAt:           timestamp('read_at', { withTimezone: true }),
  deletedAt:        deletedAt(),
  createdAt:        createdAt(),
});

// ── alert_deliveries ──────────────────────────────────────────────
// Audit log of email alerts sent (via SendGrid). Idempotency + reporting.
export const alertDeliveries = pgTable('alert_deliveries', {
  id:                  uuid('id').primaryKey().defaultRandom(),
  savedSearchId:       uuid('saved_search_id').notNull().references(() => savedSearches.id, { onDelete: 'cascade' }),
  recipientUserId:     uuid('recipient_user_id').notNull().references(() => portfolioUsers.id, { onDelete: 'cascade' }),
  listingIds:          text('listing_ids').array().notNull(),             // MLS ids included in this alert
  emailSubject:        text('email_subject').notNull(),
  sendgridMessageId:   text('sendgrid_message_id'),
  status:              text('status').notNull().default('sent'),          // 'sent' | 'failed' | 'bounced' | 'spam'
  error:               text('error'),
  sentAt:              timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
});

// ── notifications ─────────────────────────────────────────────────
// In-app notification feed for visitors and agents. Recipient XOR
// (user OR agent, not both). Powers "X new from your agent" badges.
export const notifications = pgTable('notifications', {
  id:                 uuid('id').primaryKey().defaultRandom(),
  recipientUserId:    uuid('recipient_user_id').references(() => portfolioUsers.id, { onDelete: 'cascade' }),
  recipientAgentId:   uuid('recipient_agent_id'),
  kind:               text('kind').notNull(),
  payload:            jsonb('payload').notNull().default({}),
  readAt:             timestamp('read_at', { withTimezone: true }),
  createdAt:          createdAt(),
});

// ── Type exports ──────────────────────────────────────────────────
// Drizzle-inferred types for downstream consumers. Use these in route
// handlers / business logic for compile-time safety.
export type PortfolioSite          = typeof portfolioSites.$inferSelect;
export type NewPortfolioSite       = typeof portfolioSites.$inferInsert;
export type PortfolioUser          = typeof portfolioUsers.$inferSelect;
export type NewPortfolioUser       = typeof portfolioUsers.$inferInsert;
export type PortfolioAccount       = typeof portfolioAccounts.$inferSelect;
export type NewPortfolioAccount    = typeof portfolioAccounts.$inferInsert;
export type PortfolioAccountMember = typeof portfolioAccountMembers.$inferSelect;
export type NewPortfolioAccountMember = typeof portfolioAccountMembers.$inferInsert;
export type SavedSearch            = typeof savedSearches.$inferSelect;
export type NewSavedSearch         = typeof savedSearches.$inferInsert;
export type SavedListing           = typeof savedListings.$inferSelect;
export type NewSavedListing        = typeof savedListings.$inferInsert;
export type ListingMessage         = typeof listingMessages.$inferSelect;
export type NewListingMessage      = typeof listingMessages.$inferInsert;
export type AlertDelivery          = typeof alertDeliveries.$inferSelect;
export type NewAlertDelivery       = typeof alertDeliveries.$inferInsert;
export type Notification           = typeof notifications.$inferSelect;
export type NewNotification        = typeof notifications.$inferInsert;
