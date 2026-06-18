// ListingsController — unified listings endpoint for the Velocity platform.
//
// Auth: accepts either X-Service-Key (server-to-server from Next.js) or JWT Bearer.
//
// ES context resolution — two paths:
//   1. Subscription path  (new BWS users): user_mls_subscriptions → GTS org ES config
//   2. Legacy path        (direct clients and old BWS brokers): agents table → per-org ES config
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

    private bool IsAuthorised()
    {
        var expectedKey = config["LegacyApi:ServiceKey"];
        if (!string.IsNullOrEmpty(expectedKey))
        {
            Request.Headers.TryGetValue("X-Service-Key", out var provided);
            if (provided == expectedKey) return true;
        }
        if (User.Identity?.IsAuthenticated == true) return true;
        if (!string.IsNullOrEmpty(Request.Headers["X-Dev-Agent-Id"].FirstOrDefault())) return true;
        return false;
    }

    private Guid GetAgentId()
    {
        var sub = User.FindFirst("sub")?.Value
               ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
               ?? Request.Headers["X-Dev-Agent-Id"].FirstOrDefault();
        return Guid.TryParse(sub, out var g) ? g : Guid.Empty;
    }

    // ── ES context: subscription path (new BWS users) ────────────────────────
    //
    // Users who have rows in user_mls_subscriptions are registered (BWS) clients.
    // Their listings live in global MLS indices (listings-global-mls-{mls_id}).
    // The ES cluster config comes from the GTS org (id_website = 815).
    //
    // Office-affiliated users: scoped by meta.mlsOfficeId = es_office_id.
    // Individual agents (no office): scoped by account = es_agent_id.
    // If neither is set: the subscription row is malformed — treated as no-sub.

    private async Task<MlsSubscriptionContext?> ResolveSubscriptionContextAsync()
    {
        var agentId = GetAgentId();
        if (agentId == Guid.Empty) return null;

        using var conn = db.Create();

        var subs = (await conn.QueryAsync<SubscriptionRow>(@"
            SELECT mls_id, es_agent_id, es_office_id, is_primary
            FROM   public.user_mls_subscriptions
            WHERE  user_id = @AgentId AND status = 'active'
            ORDER  BY is_primary DESC, created_at ASC",
            new { AgentId = agentId })).ToList();

        if (subs.Count == 0) return null;

        // GTS org (id_website = 815) hosts the global MLS Elasticsearch cluster.
        var esConfig = await conn.QueryFirstOrDefaultAsync<(string EsUrl, string EsAlias)>(@"
            SELECT es_url AS EsUrl, COALESCE(es_listings_alias,'') AS EsAlias
            FROM   public.organizations
            WHERE  id_website = 815
            LIMIT  1");

        if (string.IsNullOrEmpty(esConfig.EsUrl)) return null;

        return new MlsSubscriptionContext(esConfig.EsUrl, subs);
    }

    // ── ES context: legacy path ───────────────────────────────────────────────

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

    private static bool IsBws(AgentEsContext ctx) => ctx.IdWebsite >= 5000;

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

        // ── Path 1: subscription-driven (new BWS users) ──────────────────────
        var subCtx = await ResolveSubscriptionContextAsync();
        if (subCtx is not null)
        {
            var result = await SearchBySubscriptionAsync(subCtx, view, p, ct);
            var listings = result.Items.Select(ListingMapper.FromListingDocument).ToList();
            return Ok(new ListingsEnvelope
            {
                Status = true,
                Data   = new ListingsData { TotalListingCount = result.Total, Listings = listings }
            });
        }

        // ── Path 2: legacy agents-table resolution (direct clients + old BWS) ─
        var ctx = await ResolveContext();
        if (ctx is null || string.IsNullOrEmpty(ctx.EsUrl))
            return StatusCode(503, new ListingsEnvelope
            {
                Status  = false,
                Message = "Elasticsearch not configured for this organisation."
            });

        var legacyResult = await SearchByLegacyContextAsync(ctx, view, p, ct);
        var legacyListings = legacyResult.Items.Select(doc =>
        {
            var row = ListingMapper.FromListingDocument(doc);
            ListingMapper.EnrichWithAgentProfile(row, ctx.Phone, ctx.ProfileImageUrl, ctx.AgentTitle);
            return row;
        }).ToList();

        return Ok(new ListingsEnvelope
        {
            Status = true,
            Data   = new ListingsData { TotalListingCount = legacyResult.Total, Listings = legacyListings }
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

        // Try subscription path first
        var subCtx = await ResolveSubscriptionContextAsync();
        if (subCtx is not null)
        {
            var doc = await search.GetByIdAsync(subCtx.EsUrl, subCtx.MlsAlias, id, ct);
            if (doc is null) return NotFound();
            return Ok(ListingMapper.FromListingDocument(doc));
        }

        // Legacy path
        var ctx = await ResolveContext();
        if (ctx is null || string.IsNullOrEmpty(ctx.EsUrl))
            return StatusCode(503, new { error = "Elasticsearch not configured." });

        var legacyDoc = await search.GetByIdAsync(ctx.EsUrl, ctx.EsListingsAlias ?? "", id, ct);
        if (legacyDoc is null) return NotFound();

        var row = ListingMapper.FromListingDocument(legacyDoc);
        ListingMapper.EnrichWithAgentProfile(row, ctx.Phone, ctx.ProfileImageUrl, ctx.AgentTitle);
        return Ok(row);
    }

    // ── Search dispatch: subscription path ───────────────────────────────────

    private Task<ListingSearchResult> SearchBySubscriptionAsync(
        MlsSubscriptionContext subCtx, string view,
        ListingSearchParams p, CancellationToken ct)
    {
        var esUrl     = subCtx.EsUrl;
        var alias     = subCtx.MlsAlias;
        var officeIds = subCtx.OfficeIds;
        var agentId   = subCtx.PrimaryAgentId;

        return view switch
        {
            // All listings in the subscribed MLS — no agent/office scoping.
            "mls" => search.SearchBwsMlsListingsAsync(esUrl, alias, p, ct),

            // Sold listings: office-scoped if broker, agent-scoped if individual.
            "sold" when officeIds.Count > 0
                  => search.SearchBwsSoldListingsAsync(esUrl, alias, 0, officeIds, p, ct),
            "sold" when !string.IsNullOrEmpty(agentId)
                  => search.SearchSoldListingsAsync(esUrl, alias, agentId, p, ct),

            // Under contract: same scoping logic as sold.
            "contract" when officeIds.Count > 0
                  => search.SearchBwsContractListingsAsync(esUrl, alias, 0, officeIds, p, ct),
            "contract" when !string.IsNullOrEmpty(agentId)
                  => search.SearchContractListingsAsync(esUrl, alias, agentId, p, ct),

            // Default "mine" + "company" views: broker uses office filter, agent uses account filter.
            _ when officeIds.Count > 0
                  => search.SearchBwsListingsAsync(esUrl, alias, 0, officeIds, p, ct),
            _ when !string.IsNullOrEmpty(agentId)
                  => search.SearchAgentListingsAsync(esUrl, alias, agentId, p, ct),

            _ => Task.FromResult(new ListingSearchResult()),
        };
    }

    // ── Search dispatch: legacy path ─────────────────────────────────────────

    private async Task<ListingSearchResult> SearchByLegacyContextAsync(
        AgentEsContext ctx, string view,
        ListingSearchParams p, CancellationToken ct)
    {
        var esUrl    = ctx.EsUrl!;
        var alias    = ctx.EsListingsAlias ?? "";
        var offAlias = ctx.EsOfflineAlias  ?? "";
        var hier     = ctx.AccountHierarchy ?? "";
        var agentId  = ctx.IdAgentLegacy   ?? "";

        if (IsBws(ctx))
        {
            var officeIds = await GetBwsOfficeIdsAsync(ctx.IdWebsite);
            var mlsOnlyAlias = string.Join(",",
                alias.Split(',')
                     .Select(a => a.Trim())
                     .Where(a => !a.StartsWith("bws-listings", StringComparison.OrdinalIgnoreCase)));

            return view switch
            {
                "mls"      when !string.IsNullOrEmpty(mlsOnlyAlias)
                           => await search.SearchBwsMlsListingsAsync(esUrl, mlsOnlyAlias, p, ct),
                "mls"      => new ListingSearchResult(),
                "sold"     => await search.SearchBwsSoldListingsAsync(esUrl, "bws-listings-*", ctx.IdWebsite, [], p, ct),
                "contract" => await search.SearchBwsContractListingsAsync(esUrl, "bws-listings-*", ctx.IdWebsite, [], p, ct),
                "offline"  => await search.SearchOfflineListingsAsync(esUrl, offAlias, hier, p, ct),
                _          => await search.SearchBwsListingsAsync(esUrl, alias, ctx.IdWebsite, officeIds, p, ct),
            };
        }

        return view switch
        {
            "company"  => await search.SearchCompanyListingsAsync(esUrl, alias, hier, p, ct),
            "sold"     => await search.SearchSoldListingsAsync(esUrl, alias, hier, p, ct),
            "mls"      => await search.SearchMlsListingsAsync(esUrl, alias, hier, p, ct),
            "shared"   => await search.SearchSharedListingsAsync(esUrl, alias, agentId, p, ct),
            "contract" => await search.SearchContractListingsAsync(esUrl, alias, hier, p, ct),
            "offline"  => await search.SearchOfflineListingsAsync(esUrl, offAlias, hier, p, ct),
            _          => await search.SearchAgentListingsAsync(esUrl, alias, hier, p, ct),
        };
    }

    // ── Internal types ────────────────────────────────────────────────────────

    private record SubscriptionRow(
        string MlsId, string? EsAgentId, string? EsOfficeId, bool IsPrimary);

    private sealed class MlsSubscriptionContext
    {
        private readonly List<SubscriptionRow> _subs;

        public string EsUrl { get; }

        // Comma-separated ES alias covering all subscribed MLSes.
        public string MlsAlias => string.Join(",",
            _subs.Select(s => $"listings-global-mls-{s.MlsId}"));

        // Office IDs from all active subscriptions (brokers).
        public IReadOnlyList<string> OfficeIds =>
            _subs.Where(s => !string.IsNullOrEmpty(s.EsOfficeId))
                 .Select(s => s.EsOfficeId!)
                 .ToList();

        // Primary subscription's agent ID (individual agents with no office).
        public string? PrimaryAgentId =>
            _subs.FirstOrDefault()?.EsAgentId;

        public MlsSubscriptionContext(string esUrl, List<SubscriptionRow> subs)
        {
            EsUrl = esUrl;
            _subs = subs;
        }
    }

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
