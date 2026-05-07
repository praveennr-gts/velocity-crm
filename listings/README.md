# Listings — Read-Only MLS Consumer

This folder holds the **connection layer + typed schemas** for accessing the existing nationwide listings database that's populated from MLS feeds. The CRM and the broker / agent websites both read from this database; nothing in this project writes to it.

## Status: Scoping (not yet wired)

Currently the CRM uses a hardcoded `LISTING_DATA` mock in `crm/js/data.js` for development. When the Listings service is wired in, that mock is replaced with calls to the real listings DB through this layer.

## Critical rule: this is READ-ONLY

The listings database is owned by another team / service. From this project's perspective:

- ❌ **Do not** write migrations against this DB
- ❌ **Do not** modify any listings tables
- ❌ **Do not** assume the schema is stable across versions — coordinate with the listings team before any change
- ✅ **Do** type the rows we read for safety
- ✅ **Do** keep the connection read-only at the user / role level if possible
- ✅ **Do** version the schema types here so we know what shape we expect

Treat this database the way you'd treat a third-party API: a contract, not a place we own.

## Planned structure

```
listings/
  README.md                ← (this file)
  db/
    schema.ts              ← Drizzle types for tables we read (no migrations)
    client.ts              ← Read-only connection (LISTINGS_DATABASE_URL env var)
  README-types.md          ← (Future) Document each table we depend on, columns, what we use them for
```

## Connection environment variable

When wired:

```
LISTINGS_DATABASE_URL=postgres://readonly_user:pass@host:5432/listings_db
```

The user / role on the connecting side should have **SELECT only** privileges. Production deployment hardens this further (network isolation, separate read replica, etc.).

## Two connection patterns to choose from

When implementation begins, decide between:

1. **Direct DB read** — CRM API connects to the listings PostgreSQL via `LISTINGS_DATABASE_URL` and queries directly. Best when the listings DB is already PostgreSQL on a network the API can reach.

2. **Service call** — CRM API hits a thin `GET /listings/...` HTTP endpoint owned by the existing listings stack. Best when the listings DB is a different engine, or you want to firewall it.

The structure of this folder is the same either way; only `client.ts` changes.
