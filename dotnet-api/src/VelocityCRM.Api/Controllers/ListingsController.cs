// ListingsController — unified listings endpoint for the Velocity platform.
//
// Serves both:
//   - crm.react.velocity (Next.js migration app) via X-Service-Key header
//   - crm/app (Vite, Velocity CRM) via JWT Bearer token
//
// All responses use the MyListing shape (IMyListing-compatible) so both apps
// consume the same model. crm/app's contact detail listings tab will be
// updated by Alex to consume this shape.
//
// Routes:
//   GET /api/listings                   List with view + pagination + filters
//   GET /api/listings/search-filters    Static filter options
//   GET /api/listings/{id}              Single listing by ES document id

using Dapper;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Legacy;
using VelocityCRM.Core.Listings;
using VelocityCRM.Data.Common;
using VelocityCRM.Data.Listings;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/listings")]
public class ListingsController(
    IListingsSearchService search,
    IConfiguration         config,
    DbConnectionFactory    db) : ControllerBase
{
    // ── Auth ─────────────────────────────────────────────────────────────────
    // Accepts either:
    //   1. X-Service-Key header  (server-to-server from Next.js app)
    //   2. JWT Bearer token      (browser from Velocity CRM)

    private bool IsAuthorised()
    {
        // Service key check
        var expectedKey = config["LegacyApi:ServiceKey"];
        if (!string.IsNullOrEmpty(expectedKey))
        {
            Request.Headers.TryGetValue("X-Service-Key", out var provided);
            if (provided == expectedKey) return true;
        }

        // JWT Bearer check (User populated by ASP.NET auth middleware)
        if (User.Identity?.IsAuthenticated == true) return true;

        // Dev-mode bypass (X-Dev-Agent-Id header present)
        if (!string.IsNullOrEmpty(Request.Headers["X-Dev-Agent-Id"].FirstOrDefault()))
            return true;

        return false;
    }

    private Guid GetAgentId()
    {
        var sub = User.FindFirst("sub")?.Value
               ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
               ?? Request.Headers["X-Dev-Agent-Id"].FirstOrDefault();
        return Guid.TryParse(sub, out var g) ? g : Guid.Empty;
    }

    // ── ES context ───────────────────────────────────────────────────────────

    private async Task<AgentEsContext?> ResolveContext()
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentEsContext>(@"
            SELECT
                a.account_hierarchy  AS AccountHierarchy,
                a.id_agent_legacy    AS IdAgentLegacy,
                a.id_website         AS IdWebsite,
                a.phone              AS Phone,
                a.profile_image_url  AS ProfileImageUrl,
                a.agent_title        AS AgentTitle,
                o.es_url             AS EsUrl,
                o.es_listings_alias  AS EsListingsAlias,
                o.es_offline_alias   AS EsOfflineAlias
            FROM   agents        a
            JOIN   organizations o ON o.id = a.org_id
            WHERE  a.id = @agentId",
            new { agentId = GetAgentId() });
    }

    // BWS brokers have idWebsite >= 5000 (configured in legacy as BWSwebsiteIdStartsFrom).
    private static bool IsBws(AgentEsContext ctx) => ctx.IdWebsite >= 5000;

    // Returns the broker's selected MLS office IDs from broker_mls_offices.
    // Empty list = no MLS offices selected → only personal/exclusive listings queried.
    private async Task<IReadOnlyList<string>> GetBwsOfficeIdsAsync(int idWebsite)
    {
        using var conn = db.Create();
        var rows = await conn.QueryAsync<string>(@"
            SELECT bmo.office_id
            FROM   broker_mls_offices bmo
            JOIN   organizations o ON o.id_website = @idWebsite AND o.id = bmo.org_id
            WHERE  bmo.active = true",
            new { idWebsite });
        return rows.ToList();
    }

    // ── GET /api/listings ─────────────────────────────────────────────────────

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string  view           = "mine",
        [FromQuery] int     from           = 0,
        [FromQuery] int     to             = 10,
        [FromQuery] string? keyword        = null,
        [FromQuery] string? status         = null,
        [FromQuery] string? location       = null,
        [FromQuery] double? priceMin       = null,
        [FromQuery] double? priceMax       = null,
        [FromQuery] int?    beds           = null,
        [FromQuery] int?    bathsMin       = null,
        [FromQuery] string? propertyType   = null,
        [FromQuery] double? sqftMin        = null,
        [FromQuery] double? sqftMax        = null,
        [FromQuery] double? acresMin       = null,
        [FromQuery] double? acresMax       = null,
        [FromQuery] string? amenities      = null,
        [FromQuery] string? orderBy        = null,
        [FromQuery] bool    orderAscending = false,
        CancellationToken   ct             = default)
    {
        if (!IsAuthorised()) return Unauthorized();

        var ctx = await ResolveContext();
        if (ctx is null || string.IsNullOrEmpty(ctx.EsUrl))
            return StatusCode(503, new ListingsEnvelope
            {
                Status  = false,
                Message = "Elasticsearch not configured for this organisation."
            });

        var p = new ListingSearchParams
        {
            From         = from,
            Size         = Math.Max(1, to - from),
            Search       = keyword,
            Status       = status,
            Location     = location,
            PriceMin     = priceMin,
            PriceMax     = priceMax,
            Beds         = beds,
            BathsMin     = bathsMin,
            PropertyType = propertyType,
            SqFtMin      = sqftMin,
            SqFtMax      = sqftMax,
            AcresMin     = acresMin,
            AcresMax     = acresMax,
            Amenities    = amenities,
        };

        var hierarchy = ctx.AccountHierarchy ?? "";
        var agentId   = ctx.IdAgentLegacy    ?? "";
        var alias     = ctx.EsListingsAlias  ?? "";
        var offAlias  = ctx.EsOfflineAlias   ?? "";

        ListingSearchResult result;
        if (IsBws(ctx))
        {
            // Fetch the broker's selected MLS office IDs — these drive the meta.mlsOfficeId
            // filter and determine whether MLS indices in the alias are queried.
            var officeIds = await GetBwsOfficeIdsAsync(ctx.IdWebsite);

            // MLS tab: strip bws-listings-* from alias to query only MLS indices.
            var mlsOnlyAlias = string.Join(",",
                alias.Split(',')
                     .Select(a => a.Trim())
                     .Where(a => !a.StartsWith("bws-listings", StringComparison.OrdinalIgnoreCase)));

            result = view switch
            {
                // MLS: all listings from configured MLS feeds, no broker/office filter.
                "mls"      when !string.IsNullOrEmpty(mlsOnlyAlias)
                           => await search.SearchBwsMlsListingsAsync(ctx.EsUrl, mlsOnlyAlias, p, ct),
                "mls"      => new ListingSearchResult(),   // no MLS configured yet

                // Sold / contract: scoped to broker's own listings (bws-listings-* + idClient).
                "sold"     => await search.SearchBwsSoldListingsAsync(ctx.EsUrl, "bws-listings-*", ctx.IdWebsite, [], p, ct),
                "contract" => await search.SearchBwsContractListingsAsync(ctx.EsUrl, "bws-listings-*", ctx.IdWebsite, [], p, ct),

                "offline"  => await search.SearchOfflineListingsAsync(ctx.EsUrl, offAlias, hierarchy, p, ct),
                _          => await search.SearchBwsListingsAsync(ctx.EsUrl, alias, ctx.IdWebsite, officeIds, p, ct),
            };
        }
        else
        {
            result = view switch
            {
                "company"  => await search.SearchCompanyListingsAsync(ctx.EsUrl, alias, hierarchy, p, ct),
                "sold"     => await search.SearchSoldListingsAsync(ctx.EsUrl, alias, hierarchy, p, ct),
                "mls"      => await search.SearchMlsListingsAsync(ctx.EsUrl, alias, hierarchy, p, ct),
                "shared"   => await search.SearchSharedListingsAsync(ctx.EsUrl, alias, agentId, p, ct),
                "contract" => await search.SearchContractListingsAsync(ctx.EsUrl, alias, hierarchy, p, ct),
                "offline"  => await search.SearchOfflineListingsAsync(ctx.EsUrl, offAlias, hierarchy, p, ct),
                _          => await search.SearchAgentListingsAsync(ctx.EsUrl, alias, hierarchy, p, ct),
            };
        }

        var listings = result.Items.Select(doc =>
        {
            var row = ListingMapper.FromListingDocument(doc);
            ListingMapper.EnrichWithAgentProfile(row, ctx.Phone, ctx.ProfileImageUrl, ctx.AgentTitle);
            return row;
        }).ToList();

        return Ok(new ListingsEnvelope
        {
            Status  = true,
            Data    = new ListingsData { TotalListingCount = result.Total, Listings = listings }
        });
    }

    // ── GET /api/listings/search-filters ─────────────────────────────────────

    [HttpGet("search-filters")]
    public IActionResult SearchFilters()
    {
        if (!IsAuthorised()) return Unauthorized();
        return Ok(search.GetSearchFilters());
    }

    // ── GET /api/listings/{id} ────────────────────────────────────────────────

    [HttpGet("{id}")]
    public async Task<IActionResult> Get(string id, CancellationToken ct = default)
    {
        if (!IsAuthorised()) return Unauthorized();

        var ctx = await ResolveContext();
        if (ctx is null || string.IsNullOrEmpty(ctx.EsUrl))
            return StatusCode(503, new { error = "Elasticsearch not configured." });

        var doc = await search.GetByIdAsync(ctx.EsUrl, ctx.EsListingsAlias ?? "", id, ct);
        if (doc is null) return NotFound();

        var row = ListingMapper.FromListingDocument(doc);
        ListingMapper.EnrichWithAgentProfile(row, ctx.Phone, ctx.ProfileImageUrl, ctx.AgentTitle);
        return Ok(row);
    }

    // ── Internal ─────────────────────────────────────────────────────────────

    private class AgentEsContext
    {
        public string? AccountHierarchy { get; set; }
        public string? IdAgentLegacy    { get; set; }
        public int     IdWebsite        { get; set; }
        public string? Phone            { get; set; }
        public string? ProfileImageUrl  { get; set; }
        public string? AgentTitle       { get; set; }
        public string? EsUrl            { get; set; }
        public string? EsListingsAlias  { get; set; }
        public string? EsOfflineAlias   { get; set; }
    }
}
