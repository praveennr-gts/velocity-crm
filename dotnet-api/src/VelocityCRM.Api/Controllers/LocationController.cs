using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Core.Listings;
using VelocityCRM.Data.Common;
using VelocityCRM.Data.Listings;
using VelocityCRM.Data.Location;

namespace VelocityCRM.Api.Controllers;

/// <summary>
/// Location autocomplete — mirrors StatsHandler.ashx GetFullLocationSuggestGrouped.
/// Returns: cities, states, counties, neighborhoods, zipcode, regions (DX taxonomy)
///        + addresses, listingId (ES listing search)
///        + agents (optional, when includeAgent=true)
/// </summary>
[ApiController]
[Route("api/location")]
[Authorize]
public class LocationController(
    LocationService         locationService,
    IListingsSearchService  listings,
    DbConnectionFactory     db) : ControllerBase
{
    private const int BwsThreshold = 5000;
    private const int GtsWebsiteId = 815;

    private int GetIdWebsite()
    {
        var ws = User.FindFirst("id_website")?.Value;
        return int.TryParse(ws, out var n) ? n : 0; // 0 = resolve from DB below
    }

    private int GetIdAccountGroup()
    {
        var val = User.FindFirst("id_account_group")?.Value;
        return int.TryParse(val, out var n) ? n : 0;
    }

    private async Task<(int IdWebsite, int IdAccountGroup)> ResolveWebsiteAsync()
    {
        var ws  = GetIdWebsite();
        var acg = GetIdAccountGroup();
        if (ws != 0 && acg != 0) return (ws, acg);

        // JWT predates id_website claim — look up from app_user via sub claim
        try
        {
            using var conn = db.Create();
            var row = await conn.QueryFirstOrDefaultAsync<(int IdWebsite, int IdAccountGroup)>(
                "SELECT COALESCE(id_website,0) AS IdWebsite, COALESCE(id_account_group,0) AS IdAccountGroup FROM app_user WHERE id = @agentId",
                new { agentId = GetAgentId() });
            return (row.IdWebsite > 0 ? row.IdWebsite : 170, row.IdAccountGroup > 0 ? row.IdAccountGroup : 170);
        }
        catch { return (170, 170); }
    }

    // Resolve the ES cluster config for a BWS subscription user.
    // Returns (EsUrl, comma-separated MLS alias) or null if no active subscriptions.
    private async Task<(string EsUrl, string MlsAlias)?> ResolveSubscriptionEsContextAsync()
    {
        var agentId = GetAgentId();
        if (agentId == Guid.Empty) return null;

        using var conn = db.Create();

        var mlsIds = (await conn.QueryAsync<string>(@"
            SELECT mls_id
            FROM   public.user_mls_subscriptions
            WHERE  user_id = @AgentId AND status = 'active'
            ORDER  BY is_primary DESC, created_at ASC",
            new { AgentId = agentId })).ToList();

        if (mlsIds.Count == 0) return null;

        var esConfig = await conn.QueryFirstOrDefaultAsync<(string EsUrl, string)>(@"
            SELECT es_url AS EsUrl, '' AS Dummy
            FROM   public.organizations
            WHERE  id_website = 815
            LIMIT  1");

        if (string.IsNullOrEmpty(esConfig.EsUrl)) return null;

        var alias = string.Join(",", mlsIds.Select(m => $"listings-global-mls-{m}"));
        return (esConfig.EsUrl, alias);
    }

    private Guid GetAgentId()
    {
        var sub = User.FindFirst("sub")?.Value
               ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(sub, out var g) ? g : Guid.Empty;
    }

    /// <summary>
    /// Grouped location suggestions matching the legacy GetFullLocationSuggestGrouped action.
    /// Response matches: { cities, states, counties, neighborhoods, zipcode, regions, addresses, listingId, agents? }
    /// </summary>
    [HttpGet("suggest")]
    [AllowAnonymous]
    public async Task<IActionResult> Suggest(
        [FromQuery] string  keyword,
        [FromQuery] bool    includeAgent   = false,
        [FromQuery] string? listingStatus  = null,
        CancellationToken   ct             = default)
    {
        if (string.IsNullOrWhiteSpace(keyword) || keyword.Length < 2)
            return Ok(new FullLocationSuggestResult());

        var kw = keyword.Trim();
        var (idWebsite, idAccGroup) = await ResolveWebsiteAsync();

        // 1. DX taxonomy regions (cities, states, etc.)
        var regions = await locationService.SuggestAsync(kw, idWebsite, idAccGroup, ct);

        // 2. Listings — Address and ListingID groups (mirrors GetFilteredListingsAsync with searchbystreetorid)
        var (addresses, listingIds) = await GetListingGroupsAsync(kw, idWebsite, ct);

        // 3. Agents (optional)
        object? agents = null;
        if (includeAgent)
            agents = await GetAgentsAsync(kw, idAccGroup, ct);

        return Ok(new FullLocationSuggestResult
        {
            Neighborhoods = regions.Neighborhoods,
            Cities        = regions.Cities,
            States        = regions.States,
            Counties      = regions.Counties,
            Regions       = regions.Regions,
            Zipcode       = regions.ZipCodes,
            Address       = addresses,
            ListingId     = listingIds,
            Agents        = agents,
        });
    }

    // ── Listings: Address + ListingID groups ─────────────────────────────

    private async Task<(List<ListingQuickResult> addresses, List<ListingQuickResult> listingIds)>
        GetListingGroupsAsync(string keyword, int idWebsite, CancellationToken ct)
    {
        try
        {
            var addrParams = new ListingSearchParams { From = 0, Size = 10, Search = keyword };
            var idParams   = new ListingSearchParams { From = 0, Size = 10 };

            // ── Subscription path: new BWS users with no legacy id_website ──────
            // id_website == 0 means the user has no legacy site identity.
            // Check user_mls_subscriptions for their actual ES context.
            if (idWebsite == 0)
            {
                var subEsCtx = await ResolveSubscriptionEsContextAsync();
                if (subEsCtx is null) return ([], []);

                var (subEsUrl, subAlias) = subEsCtx.Value;

                // Subscription users: use agent-scoped search (keyword match in address fields).
                // ID search is unscoped — subscription users browse the full MLS.
                var addrTask = listings.SearchBwsMlsListingsAsync(subEsUrl, subAlias, addrParams, ct);
                var idTask   = listings.SearchBwsMlsListingsAsync(subEsUrl, subAlias,
                                    new ListingSearchParams { From = 0, Size = 10, Search = keyword }, ct);

                await Task.WhenAll(addrTask, idTask);
                return BuildListingGroups(addrTask.Result, idTask.Result, keyword);
            }

            // ── Legacy path: resolve ES config via id_website ────────────────────
            using var conn = db.Create();
            var esCtx = await conn.QueryFirstOrDefaultAsync<(string EsUrl, string EsAlias)>(
                "SELECT es_url AS EsUrl, es_listings_alias AS EsAlias FROM organizations WHERE id_website = @idWebsite",
                new { idWebsite });

            if (string.IsNullOrEmpty(esCtx.EsUrl)) return ([], []);

            var isBws      = idWebsite >= BwsThreshold;
            var effWebsite = isBws ? GtsWebsiteId : idWebsite;
            var agentId    = isBws ? "" : await GetAgentLegacyIdAsync();

            var legacyAddrTask = isBws
                ? listings.SearchBwsListingsAsync(esCtx.EsUrl, esCtx.EsAlias, effWebsite, [], addrParams, ct)
                : listings.SearchAgentListingsAsync(esCtx.EsUrl, esCtx.EsAlias, agentId, addrParams, ct);

            var legacyIdTask = isBws
                ? listings.SearchBwsByIdPatternAsync(esCtx.EsUrl, esCtx.EsAlias, effWebsite, keyword, idParams, ct)
                : listings.SearchAgentByIdPatternAsync(esCtx.EsUrl, esCtx.EsAlias, agentId, keyword, idParams, ct);

            await Task.WhenAll(legacyAddrTask, legacyIdTask);
            return BuildListingGroups(legacyAddrTask.Result, legacyIdTask.Result, keyword);
        }
        catch { return ([], []); }
    }

    private static (List<ListingQuickResult> addresses, List<ListingQuickResult> listingIds)
        BuildListingGroups(ListingSearchResult addrResult, ListingSearchResult idResult, string keyword)
    {
        try
        {
            var kw         = keyword.ToLowerInvariant();
            var addresses  = new List<ListingQuickResult>();
            var listingIds = new List<ListingQuickResult>();
            var seenIds    = new HashSet<string>();

            foreach (var doc in addrResult.Items)
            {
                if (!seenIds.Add(doc.Id ?? "")) continue;
                addresses.Add(ToQuickResult(doc));
            }

            foreach (var doc in idResult.Items)
            {
                if (!seenIds.Add(doc.Id ?? "")) continue;
                listingIds.Add(ToQuickResult(doc));
            }

            return (addresses, listingIds);
        }
        catch { return ([], []); }
    }

    private static ListingQuickResult ToQuickResult(VelocityCRM.Core.Listings.ListingDocument doc) => new()
    {
        IdListing      = doc.Id,
        IdMLS          = doc.Meta?.MlsId,
        Address        = doc.Address?.Street,
        AddressDisplay = doc.Address?.Full,
        AddrCity       = doc.Address?.City,
        AddrStateAbbr  = doc.Address?.StateAbbr,
        AddrZip        = doc.Address?.Zip,
        AddrCountry    = doc.Address?.Country,
        Price          = doc.Price?.Value?.ToString("C0"),
        Thumbnail      = doc.Media?.Thumbnail,
    };

    private async Task<string> GetAgentLegacyIdAsync()
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<string>(
            "SELECT id_agent FROM app_user WHERE id = @agentId",
            new { agentId = GetAgentId() }) ?? "";
    }

    // ── Agents ────────────────────────────────────────────────────────────

    private async Task<object?> GetAgentsAsync(string keyword, int idAccountGroup, CancellationToken ct)
    {
        try
        {
            // Search agents in our PostgreSQL by name matching keyword
            using var conn = db.Create();
            var kw    = $"%{keyword}%";
            var hier  = await conn.QueryFirstOrDefaultAsync<string>(
                "SELECT account_hierarchy FROM app_user WHERE id = @agentId", new { agentId = GetAgentId() }) ?? "";

            // Search users with matching name in same org hierarchy
            var matched = await conn.QueryAsync<(string Id, string Name)>(
                @"SELECT id_agent AS Id, name AS Name FROM app_user
                  WHERE (name ILIKE @kw OR email ILIKE @kw)
                    AND deleted_at IS NULL
                    AND id_account_group = @idAccGroup
                  LIMIT 10",
                new { kw, idAccGroup = idAccountGroup >= BwsThreshold ? GtsWebsiteId : idAccountGroup });

            var list = matched.Where(a => !string.IsNullOrEmpty(a.Id)).ToList();
            return list.Count > 0
                ? list.Select(a => new { Id = a.Id, Name = a.Name }).ToList()
                : null;
        }
        catch { return null; }
    }
}

// ── Result DTOs matching legacy LocationSuggestResultGrouping ────────────

public class FullLocationSuggestResult
{
    public List<LocationSuggestItem>? Neighborhoods { get; init; } = [];
    public List<LocationSuggestItem>? Cities        { get; init; } = [];
    public List<LocationSuggestItem>? States        { get; init; } = [];
    public List<LocationSuggestItem>? Counties      { get; init; } = [];
    public List<LocationSuggestItem>? Regions       { get; init; } = [];
    public List<LocationSuggestItem>? Zipcode       { get; init; } = [];
    public List<ListingQuickResult>?  Address       { get; init; } = [];
    public List<ListingQuickResult>?  ListingId     { get; init; } = [];
    public object?                    Agents        { get; init; }
}

public class ListingQuickResult
{
    public string? IdListing      { get; init; }
    public string? IdMLS          { get; init; }
    public string? Address        { get; init; }
    public string? AddressDisplay { get; init; }
    public string? AddrCity       { get; init; }
    public string? AddrStateAbbr  { get; init; }
    public string? AddrZip        { get; init; }
    public string? AddrCountry    { get; init; }
    public string? Price          { get; init; }
    public string? Thumbnail      { get; init; }
}
