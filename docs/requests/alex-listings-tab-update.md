# Request: Update Contact Detail Listings Tab — Consume MyListing Shape

> **For Alex:** Feed this file to your Claude at the start of a session.
> Run this in your repo root to read it without switching branches:
> ```
> git fetch origin develop && git show origin/develop:docs/requests/alex-listings-tab-update.md
> ```

---

## Context

The listings module has been consolidated. There is now ONE `/api/listings` endpoint
that returns data in the `MyListing` shape (matching `IMyListing` in `crm.react.velocity`).

The old `ListingsController` returning `ListingDocument[]` is retired.
The contact detail's Listings tab in `crm/app` currently consumes the old
`{ items: ListingDocument[], total, from }` shape and needs to be updated.

---

## What changed in the backend

`GET /dotnet-api/api/listings` now returns:
```ts
{
  status: true,
  data: {
    totalListingCount: number,
    listings: MyListing[]   // flat shape — same as IMyListing in crm.react.velocity
  }
}
```

`vDotnetApi.getListings()` in `client.ts` is already updated to reflect this new shape.

**Key fields in `MyListing` that the Listings tab uses:**

| Old (`ListingDocument`) | New (`MyListing`) |
|---|---|
| `id` | `idListing` |
| `address.street` | `address` |
| `address.city` | `addrCity` |
| `address.stateAbbr` | `addrStateAbbr` |
| `price.value` | `priceUnformatted` (number) or `priceDisplay` (string) |
| `features.bedrooms` | `bedroom` (string) |
| `features.bathsCombined` | `bathsCombined` (string) |
| `features.propertyType` | `decodePropertyType` |
| `meta.marketStatus` | `decodeMarketStatus` |
| `meta.mlsId` | `idMLS` |
| `meta.dateAdded` | `dateAdded` (string MM/DD/YYYY) |
| `media.thumbnail` | `propertyThumbnail` |
| `media.photos` (string[]) | `photos` (array of `{ key: number, value: string }`) |
| `media.virtualTour` | `virtualTour` |
| `size.interiorSqFt` | `sqFeetInteriorDisplay` (string, pre-formatted) |
| `agents[0].name` | `agentDirectoryName` |
| `description` | `commentsLong` |

---

## What needs updating in `ListingsTab.tsx`

The `ListingsTab` component (in `crm/app/src/pages/ListingsTab.tsx` and
`ContactDetail.tsx`) currently reads `ListingDocument` fields.

Update it to read `MyListing` fields using the mapping table above.

Specifically:
1. **`useQuery` result** — `vDotnetApi.getListings()` now returns
   `{ status, data: { totalListingCount, listings } }`. Extract:
   ```ts
   const listings = result?.data?.listings ?? []
   const total    = result?.data?.totalListingCount ?? 0
   ```

2. **Row rendering** — update field access per mapping table above.
   Photos: `listing.photos?.[0]?.value` for thumbnail instead of `listing.media?.thumbnail`.

3. **No backend changes needed** — this is a frontend-only update.

---

## Output expected

A single commit on your feature branch updating:
- `crm/app/src/pages/ListingsTab.tsx` (or wherever the listings tab renders listing rows)
- Include `docs/PR/<n>.md` backend notes as usual (frontend-only, no backend triggers).
