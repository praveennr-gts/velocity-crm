/**
 * Drizzle ORM schema for the `affinity` database, `portfolio` schema.
 * Mirrors portfolio/db/migrations/0001–0003.
 *
 * Convention: snake_case in the database, camelCase in TypeScript.
 * All tables live in the `portfolio` Postgres schema — the connection
 * sets search_path=portfolio so bare table names also work in raw SQL.
 */
import {
  pgSchema,
  serial,
  integer,
  smallint,
  text,
  boolean,
  timestamp,
  uuid,
  jsonb,
  customType,
} from 'drizzle-orm/pg-core';

// bytea is not a named export in drizzle-orm 0.36 — define via customType.
const bytea = customType<{ data: Buffer | null }>({
  dataType() { return 'bytea'; },
});

const portfolio = pgSchema('portfolio');

const ts = (col: string) => timestamp(col, { withTimezone: true });

// ── portfolio.users ────────────────────────────────────────────────────────────
// Visitor accounts registered on Affinity-powered websites.
// Mirrors: RE_RENO_Personalization.[dbo].[User_Registration]
export const users = portfolio.table('users', {
  idUser:                 serial('id_user').primaryKey(),
  idClient:               integer('id_client').notNull(),
  idWebsite:              integer('id_website').notNull(),
  provider:               text('provider').notNull().default('Website'),
  dateCreated:            ts('date_created').notNull().defaultNow(),
  lastLogin:              ts('last_login'),
  enabled:                boolean('enabled').notNull().default(true),
  emailAlert:             smallint('email_alert').notNull().default(0),
  alertFormat:            smallint('alert_format').notNull().default(1),
  customProperties:       text('custom_properties'),
  agentAssociationId:     text('agent_association_id'),
  agentAssociationEmail:  text('agent_association_email'),
  brokerAssociationId:    text('broker_association_id'),
  brokerAssociationEmail: text('broker_association_email'),
  // PII — stored encrypted; application layer handles encryption/decryption.
  // emailHash: SHA-256 bytes of lowercase email for lookup without decryption.
  // passwordHash: stored as text (bcrypt/argon2 output is an ASCII string).
  emailHash:              bytea('email_hash'),
  passwordHash:           text('password_hash'),
  usernameEncrypted:      bytea('username_encrypted'),
  passwordEncrypted:      bytea('password_encrypted'),
  emailEncrypted:         bytea('email_encrypted'),
  phoneEncrypted:         bytea('phone_encrypted'),
  countryEncrypted:       bytea('country_encrypted'),
  stateEncrypted:         bytea('state_encrypted'),
  cityEncrypted:          bytea('city_encrypted'),
  addressEncrypted:       bytea('address_encrypted'),
  zipCodeEncrypted:       bytea('zip_code_encrypted'),
  emailValidationAt:      ts('email_validation_at'),
  emailValidationGuid:    uuid('email_validation_guid'),
  resetPasswordGuid:      uuid('reset_password_guid'),
  // Velocity CRM bridge — links this visitor to a contacts.id in the velocity DB.
  // Not in the real Affinity schema; set by the Portfolio API on lead creation or email match.
  crmContactId:           text('crm_contact_id'),
  // Magic link / passwordless auth for chat leads
  magicLinkToken:         text('magic_link_token'),
  magicLinkExpiresAt:     ts('magic_link_expires_at'),
  magicLinkAttempts:      integer('magic_link_attempts').notNull().default(0),
});

// ── portfolio.sites ────────────────────────────────────────────────────────────
// Registry of broker/agent websites that integrate with the Portfolio API.
// The website sends api_key on every request; the API resolves id_client/id_website.
export const sites = portfolio.table('sites', {
  id:             serial('id').primaryKey(),
  idClient:       integer('id_client').notNull(),
  idWebsite:      integer('id_website').notNull(),
  apiKey:         uuid('api_key').notNull().defaultRandom(),
  displayName:    text('display_name').notNull(),
  agentLegacyId:  text('agent_legacy_id'),
  active:         boolean('active').notNull().default(true),
  dateCreated:    ts('date_created').notNull().defaultNow(),
});

// ── portfolio.saved_entries ────────────────────────────────────────────────────
// Single table for saved listings AND saved searches — same design as the real
// Affinity schema.
//   entry_type = 'Listing' → callString = ES listing ID, searchLocation = null
//   entry_type = 'Search'  → callString = search URL,   searchLocation = location code
// Mirrors: RE_RENO_Personalization.[dbo].[Saved_Searches_Listings]
export const savedEntries = portfolio.table('saved_entries', {
  id:             serial('id').primaryKey(),
  idClient:       integer('id_client').notNull(),
  idWebsite:      integer('id_website').notNull(),
  idUser:         integer('id_user').notNull().references(() => users.idUser, { onDelete: 'cascade' }),
  entryType:      text('entry_type').notNull(),       // 'Listing' | 'Search'
  channel:        text('channel').notNull().default('sales'),
  callString:     text('call_string').notNull(),
  searchLocation: text('search_location'),
  price:          text('price'),
  bedroom:        integer('bedroom'),
  bathsFull:      integer('baths_full'),
  bathsPartial:   integer('baths_partial'),
  title:          text('title'),
  isAlert:        boolean('is_alert').notNull().default(false),
  alertType:      integer('alert_type').notNull().default(0),
  // CRM overlay — agent assigns status on the Velocity side
  // Status values: Interested | Suggested | Not Interested | Viewing | Go Tour | Toured
  status:         text('status'),
  suggestedBy:    text('suggested_by'),               // agent UUID
  suggestedAt:    ts('suggested_at'),
  // Search-only: full criteria object round-tripped verbatim.
  // { price: ''|{min,max}, beds: ''|'1'|'4+', baths: ''|'3+', sqft: ''|{min,max}, types: string[] }
  criteria:       jsonb('criteria'),
  markToDelete:   boolean('mark_to_delete').notNull().default(false),
  dateCreated:    ts('date_created').notNull().defaultNow(),
  lastModified:   ts('last_modified').notNull().defaultNow(),
});

// ── portfolio.saved_entry_fields ───────────────────────────────────────────────
// Key-value extension for saved entries. Currently stores user notes
// (field_name = 'Note'). Generic to allow future fields without schema changes.
// Mirrors: RE_RENO_Personalization.[dbo].[Saved_Searches_Listings_Supplement]
export const savedEntryFields = portfolio.table('saved_entry_fields', {
  id:            serial('id').primaryKey(),
  idClient:      integer('id_client').notNull(),
  idWebsite:     integer('id_website').notNull(),
  idUser:        integer('id_user').notNull().references(() => users.idUser, { onDelete: 'cascade' }),
  idSavedEntry:  integer('id_saved_entry').notNull().references(() => savedEntries.id, { onDelete: 'cascade' }),
  fieldName:     text('field_name').notNull().default('Note'),
  fieldValue:    text('field_value').notNull(),
  dateCreated:   ts('date_created').notNull().defaultNow(),
  lastModified:  ts('last_modified'),
});

// ── portfolio.folder_entries ───────────────────────────────────────────────────
// Agent folder / affiliate group assignments for saved listings.
// Mirrors: RE_RENO_Personalization.[dbo].[Saved_ListingFolder_DE_SmarterAgent]
export const folderEntries = portfolio.table('folder_entries', {
  id:               serial('id').primaryKey(),
  idSavedEntry:     integer('id_saved_entry').notNull().references(() => savedEntries.id, { onDelete: 'cascade' }),
  source:           integer('source').notNull().default(1),
  listingAffId:     integer('listing_aff_id'),
  listingSubAffId:  integer('listing_sub_aff_id'),
  dateAdded:        ts('date_added').notNull().defaultNow(),
});

// ── portfolio.messages ─────────────────────────────────────────────────────────
// Visitor ↔ agent chat. No MS SQL equivalent — new feature.
// On visitor message: Fastify NOTIFY → .NET creates activity + lead in velocity DB.
// idSavedEntry = null means general support chat (no specific listing).
export const messages = portfolio.table('messages', {
  id:            serial('id').primaryKey(),
  idClient:      integer('id_client').notNull(),
  idWebsite:     integer('id_website').notNull(),
  idUser:        integer('id_user').notNull().references(() => users.idUser, { onDelete: 'cascade' }),
  idSavedEntry:  integer('id_saved_entry').references(() => savedEntries.id, { onDelete: 'set null' }),
  senderType:    text('sender_type').notNull(),       // 'visitor' | 'agent'
  senderId:      text('sender_id').notNull(),
  body:          text('body').notNull(),
  readAt:        ts('read_at'),
  // Bridge back to Velocity CRM (set by .NET after processing)
  crmActivityId: text('crm_activity_id'),
  crmContactId:  text('crm_contact_id'),
  createdAt:     ts('created_at').notNull().defaultNow(),
});

// ── Type exports ───────────────────────────────────────────────────────────────
export type User             = typeof users.$inferSelect;
export type NewUser          = typeof users.$inferInsert;
export type SavedEntry       = typeof savedEntries.$inferSelect;
export type NewSavedEntry    = typeof savedEntries.$inferInsert;
export type SavedEntryField  = typeof savedEntryFields.$inferSelect;
export type NewSavedEntryField = typeof savedEntryFields.$inferInsert;
export type FolderEntry      = typeof folderEntries.$inferSelect;
export type NewFolderEntry   = typeof folderEntries.$inferInsert;
export type Message          = typeof messages.$inferSelect;
export type NewMessage       = typeof messages.$inferInsert;
export type Site             = typeof sites.$inferSelect;
export type NewSite          = typeof sites.$inferInsert;
