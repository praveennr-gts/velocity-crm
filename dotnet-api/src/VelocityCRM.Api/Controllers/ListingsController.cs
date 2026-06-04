using Dapper;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Listings;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

/// <summary>
/// Listings — reads from the shared Elasticsearch cluster using
/// the agent's account context (id_agent_legacy, id_website, es_listings_alias).
/// CRM annotation data (notes, showings, expenses) uses PostgreSQL.
/// </summary>
[Route("api/listings")]
public class ListingsController(
    IListingsSearchService search,
    DbConnectionFactory    db) : ApiControllerBase
{
    // ── ES context resolution ─────────────────────────────────────────────────

    /// <summary>
    /// Load the ES connection details and agent context from PostgreSQL.
    /// Returns null if the agent's org has no ES config yet.
    /// </summary>
    private async Task<AgentEsContext?> ResolveEsContext()
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<AgentEsContext>("""
            SELECT
                a.id_agent_legacy   AS AgentLegacyId,
                a.id_account_group  AS IdAccountGroup,
                a.id_account        AS IdAccount,
                a.account_hierarchy AS AccountHierarchy,
                o.es_url            AS EsUrl,
                o.es_listings_alias AS EsListingsAlias,
                o.es_offline_alias  AS EsOfflineAlias
            FROM   agents        a
            JOIN   organizations o ON o.id = a.org_id
            WHERE  a.id      = @AgentId
              AND  a.org_id  = @OrgId
              AND  a.deleted_at IS NULL
            """, new { AgentId = AgentId, OrgId = OrgId });
    }

    // ── Listing search ─────────────────────────────────────────────────────────

    /// <summary>
    /// Search listings. view=mine|company|sold (default: mine).
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(ListingSearchResult), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(503)]
    public async Task<IActionResult> List(
        [FromQuery] string  view      = "mine",
        [FromQuery] int     from      = 0,
        [FromQuery] int     to        = 20,
        [FromQuery] string? keyword   = null,
        [FromQuery] string? status    = null,
        [FromQuery] double? priceMin  = null,
        [FromQuery] double? priceMax  = null,
        [FromQuery] int?    beds      = null,
        [FromQuery] string? orderBy   = "dateAdded",
        [FromQuery] bool    asc       = false)
    {
        var ctx = await ResolveEsContext();
        if (ctx is null || string.IsNullOrEmpty(ctx.EsUrl) || string.IsNullOrEmpty(ctx.EsListingsAlias))
            return StatusCode(503, new { error = "Elasticsearch not configured for this organisation. Contact your administrator." });

        var p = new ListingSearchParams
        {
            From = from, Size = Math.Max(1, to - from),
            Search = keyword, Status = status,
            PriceMin = priceMin, PriceMax = priceMax,
            Beds = beds, OrderBy = orderBy, Asc = asc,
        };

        // For "mine" and "sold" views, the ES `account` field holds the
        // full hierarchy (e.g. "170/165/2/169/82268/82278"). Use that to
        // scope to the agent's office.  Company view uses a prefix on the
        // root account group.
        var hierarchy = ctx.AccountHierarchy ?? "";
        ListingSearchResult result = view switch
        {
            "company" => await search.SearchCompanyListingsAsync(ctx.EsUrl, ctx.EsListingsAlias, hierarchy, p),
            "sold"    => await search.SearchSoldListingsAsync(ctx.EsUrl, ctx.EsListingsAlias, hierarchy, p),
            _         => await search.SearchAgentListingsAsync(ctx.EsUrl, ctx.EsListingsAlias, hierarchy, p),
        };

        result.From = from;
        return Ok(result);
    }

    /// <summary>Get single listing by ES document ID.</summary>
    [HttpGet("{id}")]
    [ProducesResponseType(typeof(ListingDocument), 200)]
    [ProducesResponseType(404)]
    [ProducesResponseType(503)]
    public async Task<IActionResult> Get(string id)
    {
        var ctx = await ResolveEsContext();
        if (ctx is null || string.IsNullOrEmpty(ctx.EsUrl) || string.IsNullOrEmpty(ctx.EsListingsAlias))
            return StatusCode(503, new { error = "Elasticsearch not configured for this organisation." });

        var listing = await search.GetByIdAsync(ctx.EsUrl, ctx.EsListingsAlias, id);
        return listing is null ? NotFound() : Ok(listing);
    }
}

/// <summary>Internal DTO — agent ES context resolved from PostgreSQL.</summary>
internal sealed record AgentEsContext(
    string? AgentLegacyId,
    int?    IdAccountGroup,
    int?    IdAccount,
    string? AccountHierarchy,
    string? EsUrl,
    string? EsListingsAlias,
    string? EsOfflineAlias);
