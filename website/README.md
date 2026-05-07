# Website Simulation Pages

These HTML files **simulate the public-facing broker / agent website** for development and testing of CRM-side features. They are NOT production website code.

## Why these exist

The real broker / agent websites are built and hosted on a separate platform that this project does not own. But several CRM features (Portfolio tools, listing alerts, "contact agent" flows) need to demonstrate the full round-trip between a website visitor and an agent in the CRM. Rather than depend on the real platform during development, we ship lightweight stand-ins.

When this CRM is deployed to production, these simulation files are replaced by real URLs to the actual broker site.

## Files

| File | Simulates | Linked from |
|---|---|---|
| `affinity_listing.html` | A single Listing Details Page on the public website | The eye icon (👁) on each listing row in the CRM's Listings tab |
| `affinity_listings.html` | The search / Sales results page on the public website | The "Sales" / "Rentals" nav links inside `affinity_listing.html`, plus the breadcrumb |
| `print_listing.html` | A print-friendly listing brochure | TBD — printer icon on the listing detail page |

## How they're invoked from the CRM

The eye-button in `crm/js/listings.jsx` opens `../website/affinity_listing.html?id={listingId}` in a new tab. The simulated page reads the `id` query param and renders the matching listing.

## Production replacement

At production, the eye-button URL gets swapped to the real broker-site URL pattern (e.g. `https://broker-site.example.com/listings/{id}`). The three files in this folder are then deleted (or kept for QA / regression testing).

## Don't do here

- Don't add new code or APIs in this folder. It's a simulation only.
- Don't reference these pages from production code or docs as if they were real.
- Don't tie any CRM data flow to file paths in this folder — every reference should be a single, replaceable URL.
