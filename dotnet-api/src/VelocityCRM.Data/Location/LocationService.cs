using System.ServiceModel;
using System.ServiceModel.Channels;
using Dapper;
using Microsoft.Extensions.Configuration;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Location;

/// <summary>
/// Wraps the Gabriels DX taxonomy service for location autocomplete.
/// Mirrors DXServiceProxyBL.GetRegionsByNameWithCountGroupedAsync from the legacy app.
/// </summary>
public class LocationService(DbConnectionFactory db, IConfiguration config)
{
    private const int    BwsThreshold = 5000;       // BWSwebsiteIdStartsFrom
    private const int    GtsWebsiteId = 815;         // GtsWebsiteIdBWS
    private const byte   DefaultLanguage = 1;
    private const ushort DefaultPort = 0;

    // ── Public API ────────────────────────────────────────────────────────

    public async Task<LocationSuggestResult> SuggestAsync(
        string  keyword,
        int     idWebsite,
        int     idAccountGroup,
        CancellationToken ct = default)
    {
        var esCtx = await GetEsContextAsync(idWebsite);
        var client = BuildDxClient();

        var request = BuildRequest(keyword, idWebsite, idAccountGroup, esCtx);

        RegionsByNameWithCountResponse? response = null;
        try
        {
            response = await client.GetRegionsByNameWithCountAsync(request);
        }
        finally
        {
            if (client is IClientChannel ch)
                try { ch.Close(); } catch { ch.Abort(); }
        }

        // Debug: distinguish null vs empty array, and check TotalCount
        var resultIsNull  = response?.Result == null;
        var resultCount   = response?.Result?.Length ?? 0;
        var totalCount    = response?.TotalCount;
        var diagSuccess   = response?.Diagnostics?.Success;
        var diagReason    = response?.Diagnostics?.UnsuccessfulReason;
        var diagPopulated = response?.Diagnostics?.IsGetterPopulated;
        Console.WriteLine($"[DX] keyword={keyword} resultNull={resultIsNull} resultLen={resultCount} total={totalCount} success={diagSuccess} populated={diagPopulated} reason={diagReason}");

        return MapResponse(response);
    }

    // ── Request builder ───────────────────────────────────────────────────

    private RegionsByNameWithCountRequest BuildRequest(
        string keyword, int idWebsite, int idAccountGroup,
        (string EsUrl, string EsAlias) esCtx)
    {
        // BWS brokers use the GTS website/account ID for DX context
        var effectiveWebsite      = idWebsite >= BwsThreshold      ? GtsWebsiteId : idWebsite;
        var effectiveAccountGroup = idAccountGroup >= BwsThreshold ? GtsWebsiteId : idAccountGroup;

        // Parse ES host from URL (strip protocol, port)
        var esHost  = new Uri(esCtx.EsUrl).Host;
        var esIndex = esCtx.EsAlias.Split(',')[0].Trim(); // first alias = primary index

        return new RegionsByNameWithCountRequest
        {
            SearchTerm       = keyword,
            SrLevels         = SrLevel.All,
            MaxResultsNumber = 1500,   // legacy uses 1500 for grouped suggest
            Offset           = 0,
            SortType         = DxSortType.NameMatchRankingFirst,

            OverrideContext = new OverrideContext
            {
                IdWebsite      = (ushort)effectiveWebsite,
                IdAccountGroup = (ushort)effectiveAccountGroup,
                IdLanguage     = DefaultLanguage,
                PortNumber     = DefaultPort,
            },

            WithCountRequestData = new WithCountRequestData
            {
                IdWebsite = (ushort)effectiveWebsite,
                Channel   = "sales",
                ConnectionInfo = new WithCountRequestConnectionInfo
                {
                    Host  = esHost,
                    Index = esIndex,
                },
                Client = new WithCountRequestClient
                {
                    AccountGroupId  = effectiveAccountGroup,
                    ServiceClientId = effectiveWebsite,
                    GlsWLevel       = -1,
                },
                Filters = new FiltersWithKeyContainer
                {
                    UniqueKey = string.Empty,
                    FilterGroupsContainers =
                    [
                        new FilterGroupsListContainer
                        {
                            Groups = [new FilterGroup { Operator = FilterOperator.Or, Filters = [] }]
                        }
                    ],
                },
            },
        };
    }

    // ── Response mapping ──────────────────────────────────────────────────

    private static LocationSuggestResult MapResponse(RegionsByNameWithCountResponse? response)
    {
        if (response?.Result is not { Length: > 0 })
            return new LocationSuggestResult();

        var all = response.Result
            .Where(r => r.Region is not null)
            .Select(r => MapRegion(r.Region!))
            .ToList();

        return new LocationSuggestResult
        {
            Cities        = all.Where(r => r.SrLevel == SrLevel.City).ToList(),
            States        = all.Where(r => r.SrLevel == SrLevel.State).ToList(),
            Counties      = all.Where(r => r.SrLevel == SrLevel.County).ToList(),
            Neighborhoods = all.Where(r => r.SrLevel == SrLevel.Neighborhood).ToList(),
            ZipCodes      = all.Where(r => r.SrLevel == SrLevel.Zip).ToList(),
            Regions       = all.Where(r => r.SrLevel == SrLevel.StateGroup).ToList(),
        };
    }

    private static LocationSuggestItem MapRegion(RenoRegion r) => new()
    {
        Id               = r.Id,
        Name             = r.Name,
        SrLevel          = r.SRLevel,
        City             = r.City,
        State            = r.State,
        StateAbbreviation = r.StateAbbreviation,
        Country          = r.Country,
        SeoPath          = r.SEOPath,
        DisplayName      = BuildDisplayName(r),
    };

    private static string BuildDisplayName(RenoRegion r)
    {
        var parts = new List<string>();
        if (!string.IsNullOrEmpty(r.Name))  parts.Add(r.Name);
        if (!string.IsNullOrEmpty(r.StateAbbreviation) && r.SRLevel != SrLevel.State)
            parts.Add(r.StateAbbreviation);
        if (!string.IsNullOrEmpty(r.Country) && r.Country != "USA" && r.Country != "United States")
            parts.Add(r.Country);
        return string.Join(", ", parts);
    }

    // ── WCF client factory ────────────────────────────────────────────────

    private IRenoDxService BuildDxClient()
    {
        var endpoint = config["DxService:Endpoint"]
            ?? "net.tcp://client.dx-production.gabriels.net/RENO/v8.4.2/DXService.svc";

        var binding = new NetTcpBinding(SecurityMode.None)
        {
            MaxReceivedMessageSize = 10_000_000,
            MaxBufferSize          = 10_000_000,
            MaxBufferPoolSize      = 524_288,
            MaxConnections         = 10,
            SendTimeout            = TimeSpan.FromMinutes(1),
            ReceiveTimeout         = TimeSpan.FromMinutes(10),
            OpenTimeout            = TimeSpan.FromMinutes(1),
            CloseTimeout           = TimeSpan.FromMinutes(1),
            ReaderQuotas           =
            {
                MaxDepth               = 32,
                MaxStringContentLength = 2_097_152,
                MaxArrayLength         = 65536,
                MaxBytesPerRead        = 4096,
                MaxNameTableCharCount  = 16384,
            },
        };

        var factory = new ChannelFactory<IRenoDxService>(binding, new EndpointAddress(endpoint));
        return factory.CreateChannel();
    }

    // ── ES context from org table ─────────────────────────────────────────

    private async Task<(string EsUrl, string EsAlias)> GetEsContextAsync(int idWebsite)
    {
        using var conn = db.Create();
        var row = await conn.QueryFirstOrDefaultAsync<(string EsUrl, string EsAlias)>(
            "SELECT es_url AS EsUrl, es_listings_alias AS EsAlias FROM organizations WHERE id_website = @idWebsite",
            new { idWebsite });

        return string.IsNullOrEmpty(row.EsUrl)
            ? ("http://aws-smes-affinity-prod.gabriels.net", "listings-website-christies-170-*")
            : row;
    }
}

// ── Result DTOs ───────────────────────────────────────────────────────────

public class LocationSuggestItem
{
    public decimal Id               { get; init; }
    public string? Name             { get; init; }
    public double  SrLevel          { get; init; }
    public string? City             { get; init; }
    public string? State            { get; init; }
    public string? StateAbbreviation { get; init; }
    public string? Country          { get; init; }
    public string? SeoPath          { get; init; }
    public string? DisplayName      { get; init; }
}

public class LocationSuggestResult
{
    public List<LocationSuggestItem> Cities        { get; init; } = [];
    public List<LocationSuggestItem> States        { get; init; } = [];
    public List<LocationSuggestItem> Counties      { get; init; } = [];
    public List<LocationSuggestItem> Neighborhoods { get; init; } = [];
    public List<LocationSuggestItem> ZipCodes      { get; init; } = [];
    public List<LocationSuggestItem> Regions       { get; init; } = [];
}
