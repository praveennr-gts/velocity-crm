/**
 * Listings routes.
 *
 *   GET  /listings           list with optional filters (price/beds/baths/sqft/type/city)
 *   GET  /listings/:id       single listing by id
 *
 * Read-only. The underlying DB connection (listings/db/client.ts) connects
 * as a SELECT-only role, so even a mistake here can't mutate listings.
 *
 * In production this whole module may be replaced (or its db client swapped)
 * to call the real listings service / MLS feed. The HTTP contract stays the
 * same so the frontend doesn't change.
 *
 * Filter semantics match the in-memory filtering the CRM frontend currently
 * does on window.LISTING_DATA. Keeping them consistent means the swap from
 * client-side filter → server-side filter is a behavior-preserving change.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, gte, lte, inArray, sql, asc } from 'drizzle-orm';
import { listingsDb, schema as listingsSchema } from '../db/listings-client.js';

// ── Zod schemas ─────────────────────────────────────────────────────────────
const ListQuery = z.object({
  // Range filters. min/max inclusive on both ends; either bound is optional.
  priceMin: z.coerce.number().int().nonnegative().optional(),
  priceMax: z.coerce.number().int().nonnegative().optional(),
  sqftMin:  z.coerce.number().int().nonnegative().optional(),
  sqftMax:  z.coerce.number().int().nonnegative().optional(),

  // Discrete-value filters. beds/baths accept e.g. "3" or "4+" (4+ = >=4) to
  // match the frontend's bedroom-pill UI. We coerce to int and a flag.
  beds:     z.string().optional(),     // "1" | "2" | "3" | "4+" | ""
  baths:    z.string().optional(),     // "1" | "2" | "3+" | ""

  // Type can be a single value or a comma-separated list. The CRM lets users
  // multi-select home types from a dropdown.
  type:     z.string().optional(),     // 'Condominium' | 'Condominium,Townhouse' | ...
  city:     z.string().optional(),
  status:   z.string().optional(),

  // Pagination. Defaults match the CRM's current page size (LD_PP = 10).
  page:     z.coerce.number().int().positive().default(1),
  limit:    z.coerce.number().int().positive().max(500).default(500),
});

// Parse "4+" → { value: 4, plus: true }; "3" → { value: 3, plus: false };
// returns null on empty/invalid.
function parseNumberPill(s: string | undefined): { value: number, plus: boolean } | null {
  if (!s) return null;
  const m = /^(\d+)(\+)?$/.exec(s.trim());
  if (!m || !m[1]) return null;
  return { value: parseInt(m[1], 10), plus: !!m[2] };
}

export async function listingsRoutes(app: FastifyInstance) {
  const router = app.withTypeProvider<ZodTypeProvider>();

  // ── Shared guard: 503 when LISTINGS_DATABASE_URL isn't configured ────────
  // listings/db/client.ts exports a null db when the URL is missing so the
  // service still starts. Every route in this module short-circuits if the
  // client isn't available — that way the rest of the CRM keeps working,
  // and the missing-config case is loud and recognizable in the frontend.
  function ensureDb(reply: any) {
    if (!listingsDb) {
      reply.code(503).send({
        error: 'listings_unavailable',
        message:
          'Listings service is not configured. Set LISTINGS_DATABASE_URL in ' +
          'the CRM API environment. See listings/README.md.',
      });
      return false;
    }
    return true;
  }

  router.get('/listings', { schema: { querystring: ListQuery } }, async (req, reply) => {
    if (!ensureDb(reply)) return;
    const q = req.query as z.infer<typeof ListQuery>;

    const conds = [] as any[];
    if (q.priceMin !== undefined) conds.push(gte(listingsSchema.listings.price, q.priceMin));
    if (q.priceMax !== undefined) conds.push(lte(listingsSchema.listings.price, q.priceMax));
    if (q.sqftMin  !== undefined) conds.push(gte(listingsSchema.listings.sqft,  q.sqftMin));
    if (q.sqftMax  !== undefined) conds.push(lte(listingsSchema.listings.sqft,  q.sqftMax));

    const bedsPill = parseNumberPill(q.beds);
    if (bedsPill) {
      conds.push(bedsPill.plus
        ? gte(listingsSchema.listings.beds, bedsPill.value)
        : eq(listingsSchema.listings.beds, bedsPill.value));
    }
    const bathsPill = parseNumberPill(q.baths);
    if (bathsPill) {
      conds.push(bathsPill.plus
        ? gte(listingsSchema.listings.baths, bathsPill.value)
        : eq(listingsSchema.listings.baths, bathsPill.value));
    }

    if (q.type) {
      const types = q.type.split(',').map(s => s.trim()).filter(Boolean);
      if (types.length === 1 && types[0]) conds.push(eq(listingsSchema.listings.type, types[0]));
      else if (types.length > 1) conds.push(inArray(listingsSchema.listings.type, types));
    }
    if (q.city)   conds.push(eq(listingsSchema.listings.city,   q.city));
    if (q.status) conds.push(eq(listingsSchema.listings.status, q.status));

    const where = conds.length ? and(...conds) : undefined;
    const offset = (q.page - 1) * q.limit;

    const rows = await listingsDb!.select().from(listingsSchema.listings)
      .where(where as any)
      .orderBy(asc(listingsSchema.listings.addr))
      .limit(q.limit)
      .offset(offset);

    // Total count for pagination metadata. Cheap on small tables; Jeya can
    // swap to an estimate when row counts get large.
    const totalRow = await listingsDb!
      .select({ n: sql<number>`count(*)::int` })
      .from(listingsSchema.listings)
      .where(where as any);
    const total = totalRow[0]?.n ?? 0;

    return { data: rows, page: q.page, limit: q.limit, total };
  });

  router.get('/listings/:id', {
    schema: { params: z.object({ id: z.string().min(1) }) }
  }, async (req, reply) => {
    if (!ensureDb(reply)) return;
    const { id } = req.params as { id: string };
    const row = await listingsDb!.select().from(listingsSchema.listings)
      .where(eq(listingsSchema.listings.id, id))
      .limit(1);
    if (!row.length) return reply.code(404).send({ error: 'not_found' });
    return { data: row[0] };
  });
}
