/**
 * Drizzle schema. Mirrors db/migrations/*.sql. Source of truth for the SQL
 * remains the migration files — this schema only describes the shape so the
 * ORM can produce type-safe queries. When the schema changes, update both
 * the migration file AND this file in lockstep.
 *
 * Convention: snake_case in the database, camelCase in TypeScript.
 */
import { pgTable, uuid, text, integer, timestamp, date, boolean, jsonb } from 'drizzle-orm/pg-core';

// Helper: timestamp columns we apply consistently.
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const deletedAt = () => timestamp('deleted_at', { withTimezone: true });

export const organizations = pgTable('organizations', {
  id:         uuid('id').primaryKey().defaultRandom(),
  externalId: text('external_id'),
  name:       text('name').notNull(),
  createdAt:  createdAt(),
  updatedAt:  updatedAt(),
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

// Type exports for downstream consumers.
export type Contact = typeof contacts.$inferSelect;
export type NewContact = typeof contacts.$inferInsert;
export type Activity = typeof activities.$inferSelect;
export type NewActivity = typeof activities.$inferInsert;
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type Agent = typeof agents.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
