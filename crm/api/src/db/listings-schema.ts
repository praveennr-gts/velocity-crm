/**
 * Drizzle schema for the Listings DB.
 *
 * Mirrors listings/db/migrations/0001_listings_init.sql. The migration SQL
 * remains the source of truth — this file just gives TypeScript callers
 * type-safe SELECTs. Physically lives under crm/api/src/db/ so it's in scope
 * for the CRM API's TypeScript build; the listings/ folder still owns the
 * migrations + the design contract (see listings/README.md).
 *
 * READ-ONLY: this project never writes to the listings DB. The client
 * connects as the `listings_reader` role which only has SELECT permission,
 * but we still avoid generating insert/update helpers from this schema as a
 * second layer of "don't write to this" intent.
 */
import { pgTable, text, integer, smallint, bigint, numeric, timestamp, jsonb } from 'drizzle-orm/pg-core';

export const listings = pgTable('listings', {
  id:            text('id').primaryKey(),
  mlsProvider:   text('mls_provider'),
  mlsListingId:  text('mls_listing_id'),

  addr:          text('addr').notNull(),
  city:          text('city').notNull(),
  state:         text('state'),
  zip:           text('zip'),
  lat:           numeric('lat'),
  lng:           numeric('lng'),

  price:         bigint('price', { mode: 'number' }).notNull(),
  beds:          smallint('beds'),
  baths:         smallint('baths'),
  sqft:          integer('sqft'),
  lotAcres:      numeric('lot_acres'),

  type:          text('type').notNull(),
  status:        text('status').notNull(),

  description:   text('description'),
  // photos is JSONB containing an array of URLs. Drizzle returns it typed
  // as `unknown` by default; we narrow at the caller.
  photos:        jsonb('photos').$type<string[]>().notNull().default([]),

  syncedAt:      timestamp('synced_at', { withTimezone: true }),
  createdAt:     timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Listing = typeof listings.$inferSelect;
