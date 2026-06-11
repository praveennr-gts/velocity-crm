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
        var client = BuildDxClient();

        var request = BuildRequest(keyword, idWebsite, idAccountGroup);

        RegionsByNameResponse? response = null;
        try
        {
            response = await client.GetRegionsByNameAsync(request);
        }
        finally
        {
            if (client is IClientChannel ch)
                try { ch.Close(); } catch { ch.Abort(); }
        }

        Console.WriteLine($"[DX] keyword={keyword} resultNull={response?.Result == null} resultLen={response?.Result?.Length ?? 0} total={response?.TotalCount} success={response?.Diagnostics?.Success}");

        return MapResponse(response);
    }

    // ── Request builder ───────────────────────────────────────────────────

    private RegionsByNameRequest BuildRequest(string keyword, int idWebsite, int idAccountGroup)
    {
        // BWS brokers use GTS website/account ID for DX context
        var effectiveWebsite      = idWebsite >= BwsThreshold      ? GtsWebsiteId : idWebsite;
        var effectiveAccountGroup = idAccountGroup >= BwsThreshold ? GtsWebsiteId : idAccountGroup;

        // Use GetRegionsByNameAsync (suggestWithCount=false path from legacy StatsHandler).
        // This only needs OverrideContext — no ES connection required.
        return new RegionsByNameRequest
        {
            SearchTerm       = keyword,
            SrLevels         = SrLevel.All,
            MaxResultsNumber = 1500,
            Offset           = 0,
            OverrideContext  = new OverrideContext
            {
                IdWebsite      = (ushort)effectiveWebsite,
                IdAccountGroup = (ushort)effectiveAccountGroup,
                IdLanguage     = DefaultLanguage,
                PortNumber     = DefaultPort,
            },
        };
    }

    // ── Response mapping ──────────────────────────────────────────────────

    private static LocationSuggestResult MapResponse(RegionsByNameResponse? response)
    {
        if (response?.Result is not { Length: > 0 })
            return new LocationSuggestResult();

        var all = response.Result
            .Where(r => r is not null)
            .Select(r => MapRegion(r!))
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
        Id                = r.Id,
        Name              = r.Name,
        SrLevel           = r.SRLevel,
        City              = r.City,
        State             = r.State,
        StateAbbreviation = r.StateAbbreviation,
        Country           = r.Country,
        SeoPath           = r.SEOPath,
        DisplayName       = BuildDisplayName(r),
        RegionFilter      = BuildRegionFilter(r),
    };

    // Builds "es.field.path:filterValue" — consumed by ListingsSearchService.GetLocationsFilter.
    // ES addresses.regions.* fields store the full hierarchical path as strings, e.g.:
    //   addresses.regions.city   = "302/302006/3020060000006"
    //   addresses.regions.state  = "302/302006"
    //   addresses.zip            = "10001"
    private static string? BuildRegionFilter(RenoRegion r)
    {
        var id      = (long)r.Id;
        var country = (long)r.CountryRegionId;
        var state   = (long)r.StateRegionId;
        var city    = (long)r.CityRegionId;

        return (int)r.SRLevel switch
        {
            30 => $"addresses.regions.country:{id}",
            50 => $"addresses.regions.state:{country}/{id}",
            60 => $"addresses.regions.county:{country}/{state}/{id}",
            70 => $"addresses.regions.city:{country}/{state}/{id}",
            // Neighborhood: no ES field; fall back to parent city
            80 when city > 0 => $"addresses.regions.city:{country}/{state}/{city}",
            // Zip: Name field holds the zip code string
            90 when !string.IsNullOrEmpty(r.Name) => $"addresses.zip:{r.Name}",
            _ => null,
        };
    }

    private static string BuildDisplayName(RenoRegion r)
    {
        // Use the region's Name from BaseEntity (city/neighborhood name),
        // or fall back to City field for City-level results.
        var label = !string.IsNullOrEmpty(r.Name) ? r.Name
                  : r.SRLevel == SrLevel.City ? r.City
                  : r.State ?? r.Country ?? "";

        var parts = new List<string> { label ?? "" };
        if (!string.IsNullOrEmpty(r.StateAbbreviation) && r.SRLevel != SrLevel.State)
            parts.Add(r.StateAbbreviation);
        if (!string.IsNullOrEmpty(r.Country) && r.Country != "USA" && r.Country != "United States")
            parts.Add(r.Country);
        return string.Join(", ", parts.Where(p => !string.IsNullOrEmpty(p)));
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
    public decimal Id                { get; init; }
    public string? Name              { get; init; }
    public double  SrLevel           { get; init; }
    public string? City              { get; init; }
    public string? State             { get; init; }
    public string? StateAbbreviation { get; init; }
    public string? Country           { get; init; }
    public string? SeoPath           { get; init; }
    public string? DisplayName       { get; init; }
    /// <summary>
    /// Opaque ES filter string in format "es.field.path:filterValue".
    /// Pass to GET /api/listings?location=... (semicolon-separate multiple).
    /// </summary>
    public string? RegionFilter      { get; init; }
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
