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
    /// Search listings.
    /// view = mine | company | sold | mls | shared | contract | offline (default: mine).
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(ListingSearchResult), 200)]
    [ProducesResponseType(503)]
    public async Task<IActionResult> List(
        [FromQuery] string  view         = "mine",
        [FromQuery] int     from         = 0,
        [FromQuery] int     to           = 20,
        [FromQuery] string? keyword      = null,
        [FromQuery] string? status       = null,
        [FromQuery] double? priceMin     = null,
        [FromQuery] double? priceMax     = null,
        [FromQuery] int?    beds         = null,
        [FromQuery] int?    baths        = null,
        [FromQuery] double? sqftMin      = null,
        [FromQuery] double? sqftMax      = null,
        [FromQuery] string? propertyType = null,
        [FromQuery] string? orderBy      = "dateAdded",
        [FromQuery] bool    asc          = false)
    {
        var ctx = await ResolveEsContext();
        if (ctx is null || string.IsNullOrEmpty(ctx.EsUrl) || string.IsNullOrEmpty(ctx.EsListingsAlias))
            return StatusCode(503, new { error = "Elasticsearch not configured for this organisation." });

        var p = new ListingSearchParams
        {
            From = from, Size = Math.Max(1, to - from),
            Search = keyword, Status = status,
            PriceMin = priceMin, PriceMax = priceMax,
            Beds = beds, Baths = baths,
            SqFtMin = sqftMin, SqFtMax = sqftMax,
            PropertyType = propertyType,
            OrderBy = orderBy, Asc = asc,
        };

        var hierarchy  = ctx.AccountHierarchy  ?? "";
        var agentId    = ctx.AgentLegacyId     ?? "";
        var listAlias  = ctx.EsListingsAlias   ?? "";
        var offAlias   = ctx.EsOfflineAlias    ?? "offline-listings";

        ListingSearchResult result = view switch
        {
            "company"  => await search.SearchCompanyListingsAsync(ctx.EsUrl, listAlias, hierarchy, p),
            "sold"     => await search.SearchSoldListingsAsync(ctx.EsUrl, listAlias, hierarchy, p),
            "mls"      => await search.SearchMlsListingsAsync(ctx.EsUrl, listAlias, hierarchy, p),
            "shared"   => await search.SearchSharedListingsAsync(ctx.EsUrl, listAlias, agentId, p),
            "contract" => await search.SearchContractListingsAsync(ctx.EsUrl, listAlias, hierarchy, p),
            "offline"  => await search.SearchOfflineListingsAsync(ctx.EsUrl, offAlias, hierarchy, p),
            _          => await search.SearchAgentListingsAsync(ctx.EsUrl, listAlias, hierarchy, p),
        };

        result.From = from;
        return Ok(result);
    }

    /// <summary>Available filter options for the listing search UI.</summary>
    [HttpGet("search-filters")]
    [ProducesResponseType(typeof(ListingSearchFilters), 200)]
    public IActionResult SearchFilters() => Ok(search.GetSearchFilters());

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
