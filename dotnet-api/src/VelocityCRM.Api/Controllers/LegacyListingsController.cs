// LegacyListingsController — serves the crm.react.velocity Next.js app.
//
// Endpoint: GET /api/legacy/listings
//
// Replicates the behaviour of the legacy ListingsHandler.ashx
// ViewMyListings action, returning data in the IMyListing shape
// the Next.js app expects.
//
// Auth: service-to-service API key (X-Service-Key header) set in
//       appsettings / environment as LegacyApi__ServiceKey.
//       The key is generated once and shared via .env files in both
//       dotnet-api and crm.react.velocity.

using Dapper;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Legacy;
using VelocityCRM.Core.Listings;
using VelocityCRM.Data.Common;
using VelocityCRM.Data.Listings;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/legacy")]
public class LegacyListingsController(
    IListingsSearchService search,
    IConfiguration         config,
    DbConnectionFactory    db) : ControllerBase
{
    // ── Auth ─────────────────────────────────────────────────────────────────

    private bool IsAuthorised()
    {
        var expected = config["LegacyApi:ServiceKey"];
        if (string.IsNullOrEmpty(expected)) return true;  // not configured → open in dev
        Request.Headers.TryGetValue("X-Service-Key", out var provided);
        return provided == expected;
    }

    // ── GET /api/legacy/listings ───────────────────────────────────────────

    /// <summary>
    /// Returns listings in the IMyListing shape for crm.react.velocity.
    /// Mirrors ListingsHandler.ashx ViewMyListings / ViewCompanyListings /
    /// ViewSoldListings / ViewMlsListings / ViewSharedListings.
    /// </summary>
    [HttpGet("listings")]
    public async Task<IActionResult> ViewMyListings(
        [FromQuery] string  view              = "mine",
        [FromQuery] int     from              = 0,
        [FromQuery] int     to                = 10,
        [FromQuery] string? orderBy           = null,
        [FromQuery] bool    orderAscending    = false,
        [FromQuery] bool    includeAdditionalData = true,
        [FromQuery] string? keyword           = null,
        CancellationToken   ct                = default)
    {
        if (!IsAuthorised()) return Unauthorized();

        // ── Resolve ES context from DB ────────────────────────────────────────
        using var conn = db.Create();
        var ctx = await conn.QueryFirstOrDefaultAsync<EsContext>(@"
            SELECT
                a.account_hierarchy,
                a.id_agent_legacy,
                a.phone,
                a.profile_image_url,
                a.agent_title,
                o.es_url,
                o.es_listings_alias
            FROM agents      a
            JOIN organizations o ON o.id = a.org_id
            WHERE a.id = @agentId",
            new { agentId = GetAgentId() });

        if (ctx is null || string.IsNullOrEmpty(ctx.EsUrl))
            return StatusCode(503, new LegacyListingsEnvelope
            {
                Status  = false,
                Message = "Elasticsearch not configured for this organisation."
            });

        // ── Search params ─────────────────────────────────────────────────────
        var size   = Math.Max(1, to - from);
        var p = new VelocityCRM.Core.Listings.ListingSearchParams
        {
            From   = from,
            Size   = size,
            Search = keyword,
        };

        // ── ES query by view ──────────────────────────────────────────────────
        var hierarchy  = ctx.AccountHierarchy ?? "";
        var agentId    = ctx.IdAgentLegacy    ?? "";
        var listAlias  = ctx.EsListingsAlias  ?? "";

        var result = view switch
        {
            "company"  => await search.SearchCompanyListingsAsync(ctx.EsUrl!, listAlias, hierarchy, p, ct),
            "sold"     => await search.SearchSoldListingsAsync(ctx.EsUrl!, listAlias, hierarchy, p, ct),
            "mls"      => await search.SearchMlsListingsAsync(ctx.EsUrl!, listAlias, hierarchy, p, ct),
            "shared"   => await search.SearchSharedListingsAsync(ctx.EsUrl!, listAlias, agentId, p, ct),
            _          => await search.SearchAgentListingsAsync(ctx.EsUrl!, listAlias, hierarchy, p, ct),
        };

        // ── Map to legacy shape ───────────────────────────────────────────────
        var listings = result.Items.Select(doc =>
        {
            var row = LegacyListingMapper.FromListingDocument(doc);
            LegacyListingMapper.EnrichWithAgentProfile(
                row,
                ctx.Phone,
                ctx.ProfileImageUrl,
                ctx.AgentTitle);
            return row;
        }).ToList();

        return Ok(new LegacyListingsEnvelope
        {
            Status  = true,
            Message = null,
            Data = new LegacyListingsData
            {
                TotalListingCount = result.Total,
                Listings          = listings,
            }
        });
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    /// Returns the agent UUID from JWT claims or dev header.
    private Guid GetAgentId()
    {
        var sub = User.FindFirst("sub")?.Value
               ?? Request.Headers["X-Dev-Agent-Id"].FirstOrDefault();
        return Guid.TryParse(sub, out var g) ? g : Guid.Empty;
    }

    // ── Internal DTO ─────────────────────────────────────────────────────────
    private class EsContext
    {
        public string? AccountHierarchy { get; set; }
        public string? IdAgentLegacy    { get; set; }
        public string? Phone            { get; set; }
        public string? ProfileImageUrl  { get; set; }
        public string? AgentTitle       { get; set; }
        public string? EsUrl            { get; set; }
        public string? EsListingsAlias  { get; set; }
    }
}
