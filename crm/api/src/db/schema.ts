/**
 * Drizzle schema. Mirrors db/migrations/*.sql. Source of truth for the SQL
 * remains the migration files — this schema only describes the shape so the
 * ORM can produce type-safe queries. When the schema changes, update both
 * the migration file AND this file in lockstep.
 *
 * Convention: snake_case in the database, camelCase in TypeScript.
 */
import { pgTable, pgSchema, uuid, text, integer, timestamp, date, boolean, jsonb, numeric } from 'drizzle-orm/pg-core';

const authSchema = pgSchema('auth');

export const credentials = authSchema.table('credentials', {
  id:            uuid('id').primaryKey().defaultRandom(),
  agentId:       uuid('agent_id').notNull(),
  email:         text('email').notNull(),
  passwordHash:  text('password_hash').notNull(),
  emailVerified: boolean('email_verified').notNull().default(false),
  active:        boolean('active').notNull().default(true),
  createdAt:     timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Helper: timestamp columns we apply consistently.
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const deletedAt = () => timestamp('deleted_at', { withTimezone: true });

export const organizations = pgTable('organizations', {
  id:                 uuid('id').primaryKey().defaultRandom(),
  externalId:         text('external_id'),
  name:               text('name').notNull(),
  clientType:         text('client_type').notNull().default('direct'),   // 'direct' | 'registered'
  subscriptionStatus: text('subscription_status'),                        // 'trial' | 'active' | 'suspended' | 'cancelled' — registered orgs only
  registeredAt:       timestamp('registered_at', { withTimezone: true }), // when the BWS org was self-created
  createdAt:          createdAt(),
  updatedAt:          updatedAt(),
});

export const agents = pgTable('agents', {
  id:         uuid('id').primaryKey().defaultRandom(),
  orgId:      uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  externalId: text('external_id'),
  email:      text('email'),
  name:       text('name'),
  createdAt:  createdAt(),
  updatedAt:  updatedAt(),
});

export const contacts = pgTable('contacts', {
  id:           uuid('id').primaryKey().defaultRandom(),
  orgId:        uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:      uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  displayAs:    text('display_as').notNull().default('person'),
  name:         text('name').notNull(),
  email:        text('email'),
  phone1:       text('phone1'),
  phone1Type:   text('phone1_type'),
  phone2:       text('phone2'),
  phone2Type:   text('phone2_type'),
  status:       text('status').notNull().default('New'),
  source:       text('source'),
  score:        integer('score').notNull().default(50),
  notes:        text('notes'),
  addedDate:    date('added_date'),
  lastContact:  date('last_contact'),
  address:      text('address'),
  city:         text('city'),
  state:        text('state'),
  zip:          text('zip'),
  country:      text('country'),
  company:      text('company'),
  title:        text('title'),
  birthday:     date('birthday'),
  types:        text('types').array().notNull().default([]),
  tagLabels:    text('tag_labels').array().notNull().default([]),
  groupLabels:  text('group_labels').array().notNull().default([]),
  syncId:       text('sync_id'),
  resourceName: text('resource_name'),
  syncSource:   jsonb('sync_source'),
  social:       text('social'),
  socialType:   text('social_type'),
  // Set when an incremental sync observed this contact's provider record was
  // deleted. The CRM row is kept and flagged, not deleted (§9). See 0018.
  providerRemovedAt: timestamp('provider_removed_at', { withTimezone: true }),
  // 'crm' = deleted via CRM UI; 'provider' = contact deleted in the provider
  // (Google) and detected via incremental syncToken delta. See migration 0031.
  deletedSource: text('deleted_source'),
  createdAt:    createdAt(),
  updatedAt:    updatedAt(),
  deletedAt:    deletedAt(),
});

export const people = pgTable('people', {
  id:           uuid('id').primaryKey().defaultRandom(),
  contactId:    uuid('contact_id').notNull().references(() => contacts.id, { onDelete: 'cascade' }),
  role:         text('role'),
  name:         text('name'),
  email:        text('email'),
  phone1:       text('phone1'),
  phone1Type:   text('phone1_type'),
  phone2:       text('phone2'),
  phone2Type:   text('phone2_type'),
  company:      text('company'),
  title:        text('title'),
  birthday:     date('birthday'),
  address:      text('address'),
  city:         text('city'),
  state:        text('state'),
  zip:          text('zip'),
  country:      text('country'),
  website:      text('website'),
  social:       text('social'),
  socialType:   text('social_type'),
  resourceName: text('resource_name'),
  // Provider-side deletion marker for this sub-person (§9). See 0018.
  providerRemovedAt: timestamp('provider_removed_at', { withTimezone: true }),
  sortOrder:    integer('sort_order').notNull().default(0),
  createdAt:    createdAt(),
  updatedAt:    updatedAt(),
  deletedAt:    deletedAt(),
});

export const activities = pgTable('activities', {
  id:              uuid('id').primaryKey().defaultRandom(),
  orgId:           uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:         uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  contactId:       uuid('contact_id').references(() => contacts.id, { onDelete: 'cascade' }),
  personId:        uuid('person_id').references(() => people.id, { onDelete: 'set null' }),
  type:            text('type').notNull(),
  subtype:         text('subtype'),
  status:          text('status').notNull().default('planned'),
  d:               date('d').notNull(),
  dt:              timestamp('dt', { withTimezone: true }),
  durationMinutes: integer('duration_minutes'),
  subject:         text('subject'),
  message:         text('message'),
  location:        text('location'),
  invitees:        jsonb('invitees'),
  source:          text('source').notNull().default('crm'),
  // 'inbound' | 'outbound' | null. Populated by Chat writers (always); future
  // Email/Text writers may populate. Null = unspecified (existing rows pre-0008).
  direction:       text('direction'),
  externalId:      text('external_id'),
  externalEtag:    text('external_etag'),
  lastSyncedAt:    timestamp('last_synced_at', { withTimezone: true }),
  createdAt:       createdAt(),
  updatedAt:       updatedAt(),
  deletedAt:       deletedAt(),
});

export const leads = pgTable('leads', {
  id:         uuid('id').primaryKey().defaultRandom(),
  orgId:      uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:    uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  contactId:  uuid('contact_id').references(() => contacts.id, { onDelete: 'set null' }),
  name:       text('name'),
  email:      text('email'),
  phone:      text('phone'),
  source:     text('source'),
  message:    text('message'),
  listing:    text('listing'),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  status:     text('status').notNull().default('new'),
  deletedAt:  deletedAt(),
});

export const dismissedProviderContacts = pgTable('dismissed_provider_contacts', {
  id:           uuid('id').primaryKey().defaultRandom(),
  orgId:        uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:      uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  provider:     text('provider').notNull(),
  providerId:   text('provider_id').notNull(),
  dismissedAt:  timestamp('dismissed_at', { withTimezone: true }).notNull().defaultNow(),
});

export const contactSyncTokens = pgTable('contact_sync_tokens', {
  id:         uuid('id').primaryKey().defaultRandom(),
  orgId:      uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:    uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  provider:   text('provider').notNull(),
  syncToken:  text('sync_token'),
  syncedAt:   timestamp('synced_at', { withTimezone: true }),
  createdAt:  timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Server-side OAuth refresh-token store (authorization-code + offline flow).
// One row per (agent, provider). refreshTokenEnc is AES-256-GCM ciphertext
// (lib/oauth-tokens.ts) and is never returned to the browser — see
// routes/oauth.ts (/oauth/google/exchange|token). Mirrors
// db/migrations/0019_provider_oauth_tokens.sql.
export const providerOauthTokens = pgTable('provider_oauth_tokens', {
  id:              uuid('id').primaryKey().defaultRandom(),
  orgId:           uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:         uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  provider:        text('provider').notNull(),
  refreshTokenEnc: text('refresh_token_enc').notNull(),
  accessToken:     text('access_token'),
  accessExpiresAt: timestamp('access_expires_at', { withTimezone: true }),
  scope:           text('scope'),
  email:           text('email'),
  createdAt:       timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:       timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// Per-user sync preferences — durable server-side replacement for localStorage.
// One row per user (upserted on preference change). Both agents and brokers are
// rows in app_user, so user_id references app_user(id). Mirrors 0020+0021 migrations.
export const userSyncPrefs = pgTable('user_sync_prefs', {
  id:                 uuid('id').primaryKey().defaultRandom(),
  orgId:              uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:             uuid('user_id').notNull(),
  contactPushOptIn:   boolean('contact_push_opt_in'),  // null = undecided | true = yes | false = no
  createdAt:          timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:          timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditEvents = pgTable('audit_events', {
  id:           uuid('id').primaryKey().defaultRandom(),
  orgId:        uuid('org_id').notNull(),
  actorAgentId: uuid('actor_agent_id'),
  actorLabel:   text('actor_label'),
  action:       text('action').notNull(),
  entityType:   text('entity_type').notNull(),
  entityId:     uuid('entity_id'),
  before:       jsonb('before'),
  after:        jsonb('after'),
  metadata:     jsonb('metadata'),
  ts:           timestamp('ts', { withTimezone: true }).notNull().defaultNow(),
});

// ─── Social Marketing (migration 0009) ──────────────────────────────────────
// Three tables that move the post composer off localStorage and onto the
// CRM DB. See 0009_social_marketing.sql for the full schema rationale.

export const socialAccounts = pgTable('social_accounts', {
  id:                  uuid('id').primaryKey().defaultRandom(),
  orgId:               uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:             uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  platform:            text('platform').notNull(),
  externalAccountId:   text('external_account_id').notNull(),
  accountLabel:        text('account_label').notNull(),
  accountAvatarUrl:    text('account_avatar_url'),
  accessToken:         text('access_token').notNull(),
  refreshToken:        text('refresh_token'),
  tokenExpiresAt:      timestamp('token_expires_at', { withTimezone: true }),
  scopes:              jsonb('scopes').$type<string[]>().notNull().default([]),
  connectedAt:         timestamp('connected_at', { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt:          timestamp('last_used_at', { withTimezone: true }),
  disconnectedAt:      timestamp('disconnected_at', { withTimezone: true }),
  metadata:            jsonb('metadata').notNull().default({}),
  createdAt:           createdAt(),
  updatedAt:           updatedAt(),
  deletedAt:           deletedAt(),
});

export const socialPosts = pgTable('social_posts', {
  id:                       uuid('id').primaryKey().defaultRandom(),
  orgId:                    uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:                  uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),

  // Logical FK to the listings DB — stored as text since the listing
  // record lives in a separate database.
  listingId:                text('listing_id').notNull(),
  listingAddr:              text('listing_addr'),
  listingCity:              text('listing_city'),
  primaryPhoto:             text('primary_photo'),

  caption:                  text('caption').notNull().default(''),
  narrationScript:          text('narration_script').notNull().default(''),

  postType:                 text('post_type').notNull(),   // video | carousel | photo
  aspectRatio:              text('aspect_ratio').notNull(),// 9:16 | 1:1 | 16:9
  tone:                     text('tone').notNull(),        // energetic | cinematic | luxury (speed)
  voice:                    text('voice').notNull().default('none'),
  music:                    text('music').notNull().default('none'),
  // Volume settings — 3-step slider in the composer ('low' | 'medium'
  // | 'high'). Persisted per-post so the rendered MP4 matches the
  // exact mix the agent heard in the preview. Mapped to Shotstack's
  // linear 0..1 volume scale in the render route (see shotstack-spec).
  musicVolume:              text('music_volume').notNull().default('medium'),
  voiceVolume:              text('voice_volume').notNull().default('medium'),

  customHeadline:           text('custom_headline'),
  customSubhead:            text('custom_subhead'),
  customStatus:             jsonb('custom_status').$type<{ label: string; color: string } | null>(),
  customPrice:              text('custom_price'),

  hidePrice:                boolean('hide_price').notNull().default(false),
  hideStats:                boolean('hide_stats').notNull().default(false),
  hideStatus:               boolean('hide_status').notNull().default(false),
  hideHeadline:             boolean('hide_headline').notNull().default(false),
  hideSubhead:              boolean('hide_subhead').notNull().default(false),
  hideEnd:                  boolean('hide_end').notNull().default(false),

  photoOrder:               jsonb('photo_order').$type<{ idx: number; included: boolean }[]>().notNull().default([]),
  platforms:                jsonb('platforms').$type<string[]>().notNull().default([]),

  status:                   text('status').notNull().default('draft'),
  scheduledAt:              timestamp('scheduled_at', { withTimezone: true }),
  firstPublishedAt:         timestamp('first_published_at', { withTimezone: true }),

  renderedVideoUrl:         text('rendered_video_url'),
  renderedVideoDurationMs:  integer('rendered_video_duration_ms'),
  narrationAudioUrl:        text('narration_audio_url'),

  // Manual render-retry counter. Increments by 1 each time the agent
  // clicks the retry circle on a Create Failed card. Drives the same
  // progressive escalation UI as social_post_publishes.retry_count
  // does for publish retries: 0 → "Retry Failed Create", 1 → "Retry
  // Create · 2nd Attempt", 2+ → "Contact Support". Reset to 0 when a
  // render succeeds. Distinct from BullMQ's internal auto-retry count
  // — this is user-initiated retries only.
  renderRetryCount:         integer('render_retry_count').notNull().default(0),

  createdAt:                createdAt(),
  updatedAt:                updatedAt(),
  deletedAt:                deletedAt(),
});

export const socialPostPublishes = pgTable('social_post_publishes', {
  id:                  uuid('id').primaryKey().defaultRandom(),
  orgId:               uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  postId:              uuid('post_id').notNull().references(() => socialPosts.id, { onDelete: 'cascade' }),
  agentId:             uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),

  platform:            text('platform').notNull(),
  socialAccountId:     uuid('social_account_id').references(() => socialAccounts.id, { onDelete: 'set null' }),

  externalPostId:      text('external_post_id'),
  externalPermalink:   text('external_permalink'),

  status:              text('status').notNull().default('pending'),
  errorCode:           text('error_code'),
  errorMessage:        text('error_message'),
  retryCount:          integer('retry_count').notNull().default(0),
  // User-initiated retries only (see 0013_publish_manual_retry_count.sql).
  // Drives the card's progressive-escalation affordance; retry_count above
  // is polluted by BullMQ auto-retries and must NOT be used for that.
  manualRetryCount:    integer('manual_retry_count').notNull().default(0),
  nextRetryAt:         timestamp('next_retry_at', { withTimezone: true }),

  queuedAt:            timestamp('queued_at', { withTimezone: true }).notNull().defaultNow(),
  attemptedAt:         timestamp('attempted_at', { withTimezone: true }),
  postedAt:            timestamp('posted_at', { withTimezone: true }),

  createdAt:           createdAt(),
  updatedAt:           updatedAt(),
});

// ── Social Post Insights ──────────────────────────────────────────────
// Time-series engagement metrics per published post-platform combination,
// pulled periodically from Meta / TikTok insights APIs. Drives the
// Analytics view's KPI strip, time-series chart, per-platform breakdown,
// and cross-post aggregations. One row per
// (post_id, platform, metric_name, captured_at). Platforms expose
// cumulative counters so the worker stores raw values and the API
// computes deltas at read-time for hourly/daily charts.
export const socialPostInsights = pgTable('social_post_insights', {
  id:             uuid('id').primaryKey().defaultRandom(),
  orgId:          uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  postId:         uuid('post_id').notNull().references(() => socialPosts.id, { onDelete: 'cascade' }),
  // 'instagram' | 'facebook' | 'tiktok' — kept free-text to match the
  // existing socialPostPublishes.platform shape.
  platform:       text('platform').notNull(),
  // Platform-specific metric identifier (e.g., 'impressions', 'reach',
  // 'video_views'). The frontend whitelists which ones to render.
  metricName:     text('metric_name').notNull(),
  // Always numeric (counts are integers in practice; numeric covers
  // float-valued metrics like avg-time-watched).
  metricValue:    numeric('metric_value').notNull(),
  // Demographic breakdowns: when a metric has an associated dimension
  // (e.g., reach by age bucket), these encode the slice. NULL for
  // top-line counters.
  dimensionName:  text('dimension_name'),
  dimensionValue: text('dimension_value'),
  capturedAt:     timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),

  createdAt:      createdAt(),
});

// ─── Notes / Tasks / Deals (migration 0014) ──────────────────────────────────

export const contactNotes = pgTable('contact_notes', {
  id:        uuid('id').primaryKey().defaultRandom(),
  orgId:     uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:   uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  contactId: uuid('contact_id').notNull().references(() => contacts.id, { onDelete: 'cascade' }),
  body:      text('body').notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

export const tasks = pgTable('tasks', {
  id:          uuid('id').primaryKey().defaultRandom(),
  orgId:       uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:     uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  contactId:   uuid('contact_id').references(() => contacts.id, { onDelete: 'cascade' }),
  title:       text('title').notNull(),
  dueAt:       timestamp('due_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt:   createdAt(),
  updatedAt:   updatedAt(),
  deletedAt:   deletedAt(),
});

export const deals = pgTable('deals', {
  id:        uuid('id').primaryKey().defaultRandom(),
  orgId:     uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  agentId:   uuid('agent_id').notNull().references(() => agents.id, { onDelete: 'cascade' }),
  contactId: uuid('contact_id').references(() => contacts.id, { onDelete: 'cascade' }),
  title:     text('title').notNull(),
  value:     numeric('value', { precision: 15, scale: 2 }),
  stage:     text('stage').notNull().default('Prospect'),
  closeDate: date('close_date'),
  notes:     text('notes'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: deletedAt(),
});

// ─── BWS Registration (migrations 0022–0025) ─────────────────────────────────

// Per-user MLS subscription. One row per (user, MLS) pair. Stores the user's
// confirmed ES agent identity within each subscribed MLS.
// user_id references public.app_user(id) — FK enforced at DB level via migration;
// omitted here because app_user is .NET-managed and not in this Drizzle schema.
export const userMlsSubscriptions = pgTable('user_mls_subscriptions', {
  id:          uuid('id').primaryKey().defaultRandom(),
  orgId:       uuid('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId:      uuid('user_id').notNull(),
  mlsId:       text('mls_id').notNull(),
  mlsName:     text('mls_name'),
  esAgentId:   text('es_agent_id'),   // agents.id from ES agents-global-mls-{mlsId}-v1
  esOfficeId:  text('es_office_id'),  // meta.mlsOfficeId from ES (auto-extracted)
  isPrimary:   boolean('is_primary').notNull().default(false),
  status:      text('status').notNull().default('active'), // 'active' | 'pending' | 'suspended'
  subscribedAt: timestamp('subscribed_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt:   createdAt(),
  updatedAt:   updatedAt(),
});

// One-time tokens for BWS email verification. Created on registration + re-send.
// user_id references public.app_user(id) — FK enforced at DB level via migration;
// omitted here because app_user is .NET-managed and not in this Drizzle schema.
export const emailVerificationTokens = authSchema.table('email_verification_tokens', {
  id:        uuid('id').primaryKey().defaultRandom(),
  userId:    uuid('user_id').notNull(),
  token:     text('token').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt:    timestamp('used_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Type exports for downstream consumers.
export type Contact = typeof contacts.$inferSelect;
export type NewContact = typeof contacts.$inferInsert;
export type Activity = typeof activities.$inferSelect;
export type NewActivity = typeof activities.$inferInsert;
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type Agent = typeof agents.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type SocialAccount = typeof socialAccounts.$inferSelect;
export type NewSocialAccount = typeof socialAccounts.$inferInsert;
export type SocialPost = typeof socialPosts.$inferSelect;
export type NewSocialPost = typeof socialPosts.$inferInsert;
export type SocialPostPublish = typeof socialPostPublishes.$inferSelect;
export type NewSocialPostPublish = typeof socialPostPublishes.$inferInsert;
export type ProviderOauthToken = typeof providerOauthTokens.$inferSelect;
export type NewProviderOauthToken = typeof providerOauthTokens.$inferInsert;
