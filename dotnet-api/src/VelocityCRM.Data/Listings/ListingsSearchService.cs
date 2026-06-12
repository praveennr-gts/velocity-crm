using System.Text.Json;
using System.Text.Json.Serialization;
using VelocityCRM.Core.Listings;

namespace VelocityCRM.Data.Listings;

/// <summary>
/// Queries Elasticsearch for listing data using raw HTTP (same approach
/// as crm/api/src/lib/es-contacts.ts in the Fastify service).
/// No ES SDK dependency — ES-version agnostic, works with v7 and v8.
/// </summary>
public class ListingsSearchService(HttpClient http) : IListingsSearchService
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    // ── Search helpers ────────────────────────────────────────────────────────

    private async Task<ListingSearchResult> SearchAsync(
        string esUrl, string alias,
        object query, int from, int size,
        CancellationToken ct)
    {
        var url = $"{esUrl.TrimEnd('/')}/{alias}/_search";
        var body   = JsonSerializer.Serialize(new { from, size, query }, JsonOpts);
        using var req = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(body, System.Text.Encoding.UTF8, "application/json"),
        };
        using var res = await http.SendAsync(req, ct);
        var json = await res.Content.ReadAsStringAsync(ct);

        using var doc = JsonDocument.Parse(json);
        var hits  = doc.RootElement.GetProperty("hits");
        var total = hits.GetProperty("total").ValueKind == JsonValueKind.Object
            ? hits.GetProperty("total").GetProperty("value").GetInt32()
            : hits.GetProperty("total").GetInt32();

        var items = hits.GetProperty("hits").EnumerateArray()
            .Select(h =>
            {
                var src = h.GetProperty("_source").GetRawText();
                var listing = JsonSerializer.Deserialize<EsListingSource>(src, JsonOpts)
                              ?? new EsListingSource();
                return MapToDocument(h.GetProperty("_id").GetString()!, listing);
            })
            .ToList();

        return new ListingSearchResult { Total = total, From = from, Items = items };
    }

    // ── IListingsSearchService ────────────────────────────────────────────────

    public Task<ListingSearchResult> SearchAgentListingsAsync(
        string esUrl, string alias, string agentLegacyId,
        ListingSearchParams p, CancellationToken ct = default)
    {
        // ES `account` field stores the full account hierarchy path
        // (e.g. "170/165/2/169/82268/82278"). Exact match = agent's office listings.
        var query = BuildQuery(p, new { term = new { account = agentLegacyId } });
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchCompanyListingsAsync(
        string esUrl, string alias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default)
    {
        // Prefix on account hierarchy = all listings under this company/branch.
        var rootId = accountHierarchy.Split('/').FirstOrDefault() ?? accountHierarchy;
        var query  = BuildQuery(p, new { prefix = new { account = rootId + "/" } });
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchSoldListingsAsync(
        string esUrl, string alias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var query = BuildQuery(p,
            new { term = new { account = accountHierarchy } },
            Term("meta.marketStatus", "Sold")
        );
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchMlsListingsAsync(
        string esUrl, string alias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var rootId = accountHierarchy.Split('/').FirstOrDefault() ?? accountHierarchy;
        var query  = BuildQuery(p,
            new { prefix = new { account = rootId + "/" } },
            Term("meta.dataSourceType", "Local MLS Listings")
        );
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchSharedListingsAsync(
        string esUrl, string alias, string agentLegacyId,
        ListingSearchParams p, CancellationToken ct = default)
    {
        // meta.idAgentsShared is a nested array — use nested query
        var query = BuildQuery(p, new
        {
            nested = new
            {
                path  = "meta",
                query = new { term = new Dictionary<string, object> { ["meta.idAgentsShared"] = agentLegacyId } },
            }
        });
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchContractListingsAsync(
        string esUrl, string alias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var query = BuildQuery(p,
            new { term = new { account = accountHierarchy } },
            Terms("meta.marketStatus", new[] { "Under Contract", "Contract Pending" })
        );
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchOfflineListingsAsync(
        string esUrl, string offlineAlias, string accountHierarchy,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var rootId = accountHierarchy.Split('/').FirstOrDefault() ?? accountHierarchy;
        var query  = BuildQuery(p, new { prefix = new { account = rootId + "/" } });
        return SearchAsync(esUrl, offlineAlias, query, p.From, p.Size, ct);
    }

    // ── BWS broker search methods ─────────────────────────────────────────────
    //
    // BWS brokers (idWebsite >= 5000) store listings under idClient (integer) in ES.
    // The alias is pre-computed in organizations.es_listings_alias:
    //   Default (no MLS):  "bws-listings-*"
    //   With MLS selected: "bws-listings-*,listings-global-mls-309,listings-global-mls-178,..."
    //
    // When MLS aliases are present, the office filter (meta.mlsOfficeId) is added
    // to show only listings from the broker's selected offices.

    public Task<ListingSearchResult> SearchBwsListingsAsync(
        string esUrl, string alias, int idWebsite, IReadOnlyList<string> officeIds,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var query = BuildQuery(p, BuildBwsFilters(idWebsite, officeIds));
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchBwsSoldListingsAsync(
        string esUrl, string alias, int idWebsite, IReadOnlyList<string> officeIds,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var query = BuildQuery(p,
            BuildBwsFilters(idWebsite, officeIds),
            Term("meta.marketStatus", "Sold"));
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchBwsContractListingsAsync(
        string esUrl, string alias, int idWebsite, IReadOnlyList<string> officeIds,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var query = BuildQuery(p,
            BuildBwsFilters(idWebsite, officeIds),
            Terms("meta.marketStatus", new[] { "Under Contract", "Contract Pending" }));
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchBwsMlsListingsAsync(
        string esUrl, string mlsOnlyAlias,
        ListingSearchParams p, CancellationToken ct = default)
    {
        // All listings from configured MLS feeds — no broker or office restriction.
        // mlsOnlyAlias is the full alias with bws-listings-* removed, e.g.
        // "listings-global-mls-701,listings-global-mls-178"
        var query = BuildQuery(p);
        return SearchAsync(esUrl, mlsOnlyAlias, query, p.From, p.Size, ct);
    }

    // BWS filter strategy:
    //
    // idClient in global MLS indices (listings-global-mls-*) holds the MLS
    // submitter's account ID, NOT the subscribing broker's idWebsite.
    // So idClient filtering is only meaningful for bws-listings-* (exclusive/
    // manually entered listings). When offices are selected, the alias already
    // includes both bws-listings-* AND the MLS indices; meta.mlsOfficeId is
    // the correct and sufficient filter for the MLS portion.
    //
    // Two modes:
    //  No offices → query bws-listings-* only, filter by idClient
    //  Offices selected → query all aliases, filter by meta.mlsOfficeId only
    private static object[] BuildBwsFilters(int idWebsite, IReadOnlyList<string> officeIds)
    {
        if (officeIds.Count == 0)
            return [Terms("idClient", new[] { idWebsite.ToString() })];

        return [Terms("meta.mlsOfficeId", officeIds)];
    }

    public Task<ListingSearchResult> SearchAgentByIdPatternAsync(
        string esUrl, string alias, string agentLegacyId, string pattern,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var wc    = $"*{pattern}*";
        var query = new
        {
            @bool = new
            {
                must = new object[]
                {
                    new { term = new { account = agentLegacyId } },   // scoped to agent
                    new
                    {
                        @bool = new
                        {
                            should = new object[]
                            {
                                new { wildcard = new Dictionary<string, object> { ["meta.idMLS"] = new { value = wc, case_insensitive = true } } },
                                new { wildcard = new Dictionary<string, object> { ["meta.idWeb"] = new { value = wc, case_insensitive = true } } },
                                new { wildcard = new Dictionary<string, object> { ["id"]          = new { value = wc, case_insensitive = true } } },
                            },
                            minimum_should_match = 1,
                        }
                    }
                }
            }
        };
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public Task<ListingSearchResult> SearchBwsByIdPatternAsync(
        string esUrl, string alias, int idWebsite, string pattern,
        ListingSearchParams p, CancellationToken ct = default)
    {
        var wc    = $"*{pattern}*";
        var query = new
        {
            @bool = new
            {
                must = new object[]
                {
                    Terms("idClient", new[] { idWebsite.ToString() }),  // scoped to broker
                    new
                    {
                        @bool = new
                        {
                            should = new object[]
                            {
                                new { wildcard = new Dictionary<string, object> { ["meta.idMLS"] = new { value = wc, case_insensitive = true } } },
                                new { wildcard = new Dictionary<string, object> { ["meta.idWeb"] = new { value = wc, case_insensitive = true } } },
                                new { wildcard = new Dictionary<string, object> { ["id"]          = new { value = wc, case_insensitive = true } } },
                            },
                            minimum_should_match = 1,
                        }
                    }
                }
            }
        };
        return SearchAsync(esUrl, alias, query, p.From, p.Size, ct);
    }

    public ListingSearchFilters GetSearchFilters() => new()
    {
        PropertyTypes  = ["Condominium", "Single Family", "Townhouse", "Co-op", "Multi-Family",
                          "Land", "Commercial", "Rental", "Other"],
        MarketStatuses = ["Available", "Sold", "Under Contract", "Contract Pending",
                          "Rented", "Back on Market", "Temporarily Off Market"],
        Channels       = ["Sales", "Rental"],
        DataSources    = ["Broker Listings", "Local MLS Listings"],
    };

    public async Task<ListingDocument?> GetByIdAsync(
        string esUrl, string alias, string listingId,
        CancellationToken ct = default)
    {
        // Wildcard aliases (e.g. "listings-website-christies-170-*") do not
        // support direct _doc GET — use _search with an _id term filter instead.
        var url  = $"{esUrl.TrimEnd('/')}/{alias}/_search";
        var body = JsonSerializer.Serialize(new
        {
            size  = 1,
            query = new { ids = new { values = new[] { listingId } } },
        }, JsonOpts);

        using var req = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = new StringContent(body, System.Text.Encoding.UTF8, "application/json"),
        };
        using var res = await http.SendAsync(req, ct);
        if (!res.IsSuccessStatusCode) return null;

        var json = await res.Content.ReadAsStringAsync(ct);
        using var doc = JsonDocument.Parse(json);
        var hits = doc.RootElement.GetProperty("hits").GetProperty("hits");
        if (hits.GetArrayLength() == 0) return null;

        var hit = hits[0];
        var src = hit.GetProperty("_source").GetRawText();
        var listing = JsonSerializer.Deserialize<EsListingSource>(src, JsonOpts) ?? new EsListingSource();
        var result  = MapToDocument(listingId, listing);
        result.Description = listing.Description?.Details?.Full?.GetValueOrDefault("eng");
        return result;
    }

    // ── Query builder ─────────────────────────────────────────────────────────

    private static object BuildQuery(ListingSearchParams p, params object[] extra)
    {
        var must = new List<object>(extra);

        // addresses.street uses keyword_search_analyzer — use .suggest sub-field (standard analyzer)
        // for partial/tokenized address matching (e.g. "lot 285" matching "LOT 285 MADERIA ST").
        if (!string.IsNullOrEmpty(p.Search))
            must.Add(new { multi_match = new { query = p.Search, fields = new[] { "addresses.street.suggest", "addresses.streetDisplay.eng", "meta.idMLS" } } });

        if (!string.IsNullOrEmpty(p.Status))
            must.Add(Term("meta.marketStatus", p.Status));

        // Location filter — semicolon-separated "es.field:value" pairs, OR logic between them.
        // Mirrors legacy ListingSearchFilterProvider.GetLocationsFilter.
        if (!string.IsNullOrEmpty(p.Location))
        {
            var filters = p.Location
                .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(entry =>
                {
                    var sep   = entry.IndexOf(':');
                    if (sep < 0) return null;
                    var field = entry[..sep];
                    var value = entry[(sep + 1)..];
                    return string.IsNullOrEmpty(field) || string.IsNullOrEmpty(value)
                        ? null
                        : (object)Term(field, value);
                })
                .Where(f => f is not null)
                .ToArray();

            if (filters.Length == 1)
                must.Add(filters[0]!);
            else if (filters.Length > 1)
                must.Add(new { @bool = new { should = filters, minimum_should_match = 1 } });
        }

        if (p.PriceMin.HasValue || p.PriceMax.HasValue)
        {
            var range = new Dictionary<string, object?>();
            if (p.PriceMin.HasValue) range["gte"] = p.PriceMin;
            if (p.PriceMax.HasValue) range["lte"] = p.PriceMax;
            must.Add(new { range = new Dictionary<string, object> { ["price.value"] = range } });
        }

        if (p.Beds.HasValue)
            must.Add(Term("features.bedrooms", p.Beds.Value));

        // Bathrooms — features.baths.full (gte)
        if (p.BathsMin.HasValue)
            must.Add(new { range = new Dictionary<string, object> { ["features.baths.full"] = new { gte = p.BathsMin.Value } } });

        // Property type — features.propertyType (keyword exact match)
        if (!string.IsNullOrEmpty(p.PropertyType))
            must.Add(Term("features.propertyType", p.PropertyType));

        // Interior sqft — size.interior.imperial.value
        if (p.SqFtMin.HasValue || p.SqFtMax.HasValue)
        {
            var r = new Dictionary<string, object?>();
            if (p.SqFtMin.HasValue) r["gte"] = p.SqFtMin.Value;
            if (p.SqFtMax.HasValue) r["lte"] = p.SqFtMax.Value;
            must.Add(new { range = new Dictionary<string, object> { ["size.interior.imperial.value"] = r } });
        }

        // Lot acres — size.lot.imperial.value
        if (p.AcresMin.HasValue || p.AcresMax.HasValue)
        {
            var r = new Dictionary<string, object?>();
            if (p.AcresMin.HasValue) r["gte"] = p.AcresMin.Value;
            if (p.AcresMax.HasValue) r["lte"] = p.AcresMax.Value;
            must.Add(new { range = new Dictionary<string, object> { ["size.lot.imperial.value"] = r } });
        }

        // Amenities — features.popularFeatures (keyword array, all selected must match)
        if (!string.IsNullOrEmpty(p.Amenities))
        {
            foreach (var amenity in p.Amenities.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                must.Add(Term("features.popularFeatures", amenity));
        }

        return new { @bool = new { must } };
    }

    // Helpers — produce correct dot-notation ES field names via Dictionary
    // (C# anonymous type property names can't contain dots).
    private static object Term(string field, object value)
        => new { term = new Dictionary<string, object> { [field] = value } };

    private static object Terms(string field, IEnumerable<object> values)
        => new { terms = new Dictionary<string, object> { [field] = values } };

    private static object Terms(string field, IEnumerable<string> values)
        => new { terms = new Dictionary<string, object> { [field] = values } };

    // ── ES source → domain model mapping ─────────────────────────────────────

    private static ListingDocument MapToDocument(string id, EsListingSource src)
    {
        var addr = src.Addresses?.FirstOrDefault();
        return new ListingDocument
        {
            Id           = id,
            MarketStatus = src.Meta?.MarketStatus,
            Website      = src.Meta?.Website,
            Address = addr == null ? null : new ListingAddress
            {
                Street    = addr.Street ?? Lang(addr.StreetDisplay),
                Full      = Lang(addr.Full),
                City      = Lang(addr.City),
                State     = Lang(addr.State),
                StateAbbr = addr.StateAbbreviation,
                Zip       = addr.Zip,
                Country   = Lang(addr.Country),
                County    = Lang(addr.County),
            },
            Features = src.Features == null ? null : new ListingFeatures
            {
                Bedrooms      = src.Features.Bedrooms,
                BathsFull     = src.Features.Baths?.Full,
                BathsPartial  = src.Features.Baths?.Partial,
                BathsCombined = src.Features.Baths?.Combined,
                PropertyType  = src.Features.PropertyType,
                PropertyTypes = src.Features.PropertyType is not null ? [src.Features.PropertyType] : [],
                PopularFeatures = src.Features.PopularFeatures ?? [],
                LifeStyleTypes  = src.Features.LifeStyleTypes ?? [],
                ParkingTypes    = src.Features.ParkingTypes ?? [],
                PetPolicies     = src.Features.PetPolicies ?? [],
            },
            Price = src.Price == null ? null : new ListingPrice { Value = src.Price.Value },
            Size  = new ListingSize
            {
                InteriorSqFt = src.Size?.Interior?.Imperial?.Value,
                LotAcres     = src.Size?.Lot?.Imperial?.Value,
            },
            Media = new ListingMedia
            {
                Photos      = src.Media?.Photos?.Select(p => p.Url ?? "").Where(u => u != "").ToList() ?? [],
                VirtualTour = src.Media?.VirtualTour,
                VideoTour   = src.Media?.VideoTour,
                Thumbnail   = src.Media?.Thumbnail ?? src.Media?.Photos?.FirstOrDefault()?.Url,
            },
            Meta = src.Meta == null ? null : new ListingMeta
            {
                MlsId          = src.Meta.IdMLS,
                Type           = src.Meta.Type,
                DataSourceType = src.Meta.DataSourceType,
                IdProperty     = src.Meta.IdProperty,
                DateAdded      = ParseEsDate(src.Meta.Date?.Added),
                IdAgentsShared = src.Meta.IdAgentsShared ?? [],
                IdWeb          = src.Meta.IdWeb is not null ? [src.Meta.IdWeb] : [],
            },
            Advertiser = src.Advertiser == null ? null : new ListingAdvertiser
            {
                Name               = src.Advertiser.Name,
                ListingAttribution = src.Advertiser.ListingAttribution,
            },
            Agents = src.Agents?.Select(a => new ListingAgent { Id = a.Id, Name = a.Name }).ToList() ?? [],
            Flags  = src.Flags == null ? null : new ListingFlags
            {
                Status       = src.Flags.Status ?? [],
                PriceChanged = src.Flags.PriceChanged,
            },
        };
    }

    // ── ES source DTOs (internal, not exposed) ────────────────────────────────

    private class EsListingSource
    {
        public List<EsAddress>? Addresses   { get; set; }
        public EsFeatures?      Features    { get; set; }
        public EsPrice?         Price       { get; set; }
        public EsSize?          Size        { get; set; }
        public EsMedia?         Media       { get; set; }
        public EsMeta?          Meta        { get; set; }
        public EsAdvertiser?    Advertiser  { get; set; }
        public List<EsAgent>?   Agents      { get; set; }
        public EsFlags?         Flags       { get; set; }
        public EsDescription?   Description { get; set; }
    }

    // Helper — extract English text from a multi-language field object.
    private static string? Lang(Dictionary<string, string>? d)
        => d?.GetValueOrDefault("eng");

    private class EsAddress
    {
        // Plain string fields
        public string? Street          { get; set; }
        public string? Zip             { get; set; }
        public string? StateAbbreviation { get; set; }
        public string? CountryISO3     { get; set; }

        // Multi-language object fields
        public Dictionary<string, string>? Full         { get; set; }
        public Dictionary<string, string>? Country      { get; set; }
        public Dictionary<string, string>? State        { get; set; }
        public Dictionary<string, string>? City         { get; set; }
        public Dictionary<string, string>? County       { get; set; }
        public Dictionary<string, string>? StreetDisplay { get; set; }

        // Nested region ID object (not used for display)
        public EsRegions? Regions { get; set; }
    }

    private class EsRegions
    {
        public string? Country { get; set; }
        public string? State   { get; set; }
        public string? City    { get; set; }
        public string? County  { get; set; }
    }

    private class EsFeatures
    {
        public int?          Bedrooms          { get; set; }
        public EsBaths?      Baths             { get; set; }
        public string?       PropertyType      { get; set; }   // string in real ES (not array)
        public List<string>? PopularFeatures   { get; set; }
        public List<string>? LocationAmenities { get; set; }
        public List<string>? LotFeatures       { get; set; }
        public List<string>? LifeStyleTypes    { get; set; }
        public List<string>? ParkingTypes      { get; set; }
        public List<string>? PetPolicies       { get; set; }
    }

    private class EsBaths
    {
        public int? Full     { get; set; }
        public int? Partial  { get; set; }
        public int? Combined { get; set; }
    }

    private class EsPrice  { public double? Value { get; set; } }

    private class EsSize
    {
        public EsSizeDetail? Interior { get; set; }
        public EsSizeDetail? Lot      { get; set; }
    }

    private class EsSizeDetail
    {
        public EsImperial? Imperial { get; set; }
    }

    private class EsImperial { public double? Value { get; set; } }

    private class EsMedia
    {
        public string?        Thumbnail   { get; set; }
        public List<EsPhoto>? Photos      { get; set; }
        public string?        VirtualTour { get; set; }
        public string?        VideoTour   { get; set; }
    }

    private class EsPhoto { public string? Url { get; set; } }

    private class EsMeta
    {
        public string?       Website        { get; set; }
        public string?       MarketStatus   { get; set; }
        public string?       Type           { get; set; }
        public string?       DataSourceType { get; set; }
        public string?       IdProperty     { get; set; }
        // idMLS and idWeb are strings in some indices, arrays in others (e.g. listings-global-mls-*)
        [JsonConverter(typeof(StringOrFirstArrayElementConverter))]
        public string?       IdMLS          { get; set; }
        [JsonConverter(typeof(StringOrFirstArrayElementConverter))]
        public string?       IdWeb          { get; set; }
        public List<string>? IdAgentsShared { get; set; }
        public EsMetaDate?   Date           { get; set; }
        public string?       MlsOfficeId    { get; set; }
    }

    // Handles ES fields that are a plain string in some indices but a string[]
    // in others (e.g. meta.idMLS). Returns the value or the first array element.
    private sealed class StringOrFirstArrayElementConverter : JsonConverter<string?>
    {
        public override string? Read(ref Utf8JsonReader reader, Type t, JsonSerializerOptions o)
        {
            if (reader.TokenType == JsonTokenType.String)
                return reader.GetString();

            if (reader.TokenType == JsonTokenType.StartArray)
            {
                string? first = null;
                while (reader.Read() && reader.TokenType != JsonTokenType.EndArray)
                    if (reader.TokenType == JsonTokenType.String && first is null)
                        first = reader.GetString();
                return first;
            }

            reader.Skip();
            return null;
        }

        public override void Write(Utf8JsonWriter w, string? v, JsonSerializerOptions o)
            => w.WriteStringValue(v);
    }

    private class EsMetaDate
    {
        public string? Added       { get; set; }   // e.g. "2025-03-07 13:00:00 -0400"
        public string? LastUpdated { get; set; }
    }

    private static DateTime? ParseEsDate(string? s)
    {
        if (string.IsNullOrEmpty(s)) return null;
        return DateTimeOffset.TryParse(s, out var dto) ? dto.UtcDateTime : null;
    }

    private class EsAdvertiser
    {
        public string? Name               { get; set; }
        public string? ListingAttribution { get; set; }
    }

    private class EsAgent
    {
        public string? Id   { get; set; }
        public string? Name { get; set; }
    }

    private class EsFlags
    {
        public List<string>? Status       { get; set; }
        public bool          PriceChanged { get; set; }
    }

    private class EsDescription
    {
        public EsDescDetails? Details { get; set; }
    }

    private class EsDescDetails
    {
        public Dictionary<string, string>? Full    { get; set; }   // { "eng": "..." }
        public Dictionary<string, string>? Excerpt { get; set; }
    }
}
