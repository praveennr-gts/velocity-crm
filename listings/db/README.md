# listings/db/

The migrations for the temporary local `velocity_listings` Postgres database.

The TypeScript schema and client (`listings-schema.ts`, `listings-client.ts`) live under `crm/api/src/db/` so the CRM API's build pipeline can compile them — see the parent `listings/README.md` for the rationale and the design contract.

## Files

```
migrations/
  0001_listings_init.sql               ← Schema: listings table + indexes + updated_at trigger
  0002_seed_demo_listings.sql          ← INSERTs for 30 demo NYC listings (generated)
  0003_grant_reader_role.sql           ← Creates listings_reader role with SELECT-only grant
  _generate_seed.js                    ← Run with Node to regenerate 0002 from JS source
```

Run them in numeric order against an empty `velocity_listings` database. See the parent README for the docker exec commands.
