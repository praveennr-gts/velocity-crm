namespace VelocityCRM.Core.Listings;

/// <summary>
/// Elasticsearch listing document — maps the fields from the shared
/// listings index (ListingESInfo in the legacy codebase). Only the
/// fields the CRM UI needs are projected; the full description.details.full
/// field is excluded from list queries to keep responses small.
/// </summary>
public class ListingDocument
{
    public string   Id          { get; set; } = "";   // ES _id e.g. "756-l-757-dcdc2243598"
    public string?  Website     { get; set; }
    public string?  MarketStatus { get; set; }

    public ListingAddress?  Address     { get; set; }
    public ListingFeatures? Features    { get; set; }
    public ListingPrice?    Price       { get; set; }
    public ListingSize?     Size        { get; set; }
    public ListingMedia?    Media       { get; set; }
    public ListingMeta?     Meta        { get; set; }
    public ListingAdvertiser? Advertiser { get; set; }
    public List<ListingAgent> Agents    { get; set; } = [];
    public List<OpenHouse>  OpenHouses  { get; set; } = [];
    public ListingFlags?    Flags       { get; set; }
    public string?          Description { get; set; }  // full description (detail view only)
}

public class ListingAddress
{
    public string? Street     { get; set; }
    public string? City       { get; set; }
    public string? State      { get; set; }
    public string? StateAbbr  { get; set; }
    public string? Zip        { get; set; }
    public string? Country    { get; set; }
    public string? County     { get; set; }
    public string? Full       { get; set; }
    public double? Latitude   { get; set; }
    public double? Longitude  { get; set; }
}

public class ListingFeatures
{
    public int?    Bedrooms      { get; set; }
    public int?    BathsFull     { get; set; }
    public int?    BathsPartial  { get; set; }
    public int?    BathsCombined { get; set; }
    public string? PropertyType  { get; set; }
    public List<string> PropertyTypes  { get; set; } = [];
    public List<string> ParkingTypes   { get; set; } = [];
    public List<string> PetPolicies    { get; set; } = [];
    public List<string> PopularFeatures { get; set; } = [];
    public List<string> LifeStyleTypes { get; set; } = [];
}

public class ListingPrice
{
    public double? Value { get; set; }
}

public class ListingSize
{
    public double? InteriorSqFt  { get; set; }
    public double? LotAcres      { get; set; }
}

public class ListingMedia
{
    public List<string> Photos      { get; set; } = [];
    public string?      VirtualTour { get; set; }
    public string?      VideoTour   { get; set; }
    public string?      Thumbnail   { get; set; }
}

public class ListingMeta
{
    public string?       MlsId       { get; set; }
    public string?       Type        { get; set; }   // channel: Active, Expired, etc.
    public string?       DataSourceType { get; set; }
    public string?       IdProperty  { get; set; }
    public DateTime?     DateAdded       { get; set; }
    public DateTime?     DateLastUpdated { get; set; }
    public List<string>  IdAgentsShared  { get; set; } = [];
    public List<string>  IdWeb           { get; set; } = [];
}

public class ListingAdvertiser
{
    public string? Name { get; set; }
    public string? ListingUrl { get; set; }
    public string? ListingAttribution { get; set; }
}

public class ListingAgent
{
    public string? Id   { get; set; }
    public string? Name { get; set; }
}

public class OpenHouse
{
    public DateTime? From { get; set; }
    public DateTime? To   { get; set; }
}

public class ListingFlags
{
    public List<string> Status       { get; set; } = [];
    public bool         PriceChanged { get; set; }
}

public class ListingSearchParams
{
    public int     From     { get; set; } = 0;
    public int     Size     { get; set; } = 20;
    public string? Search   { get; set; }
    public string? Status   { get; set; }   // market status filter
    public double? PriceMin { get; set; }
    public double? PriceMax { get; set; }
    public int?    Beds         { get; set; }
    public int?    BathsMin     { get; set; }   // features.baths.full >=
    public double? SqFtMin      { get; set; }   // size.interior.imperial.value >=
    public double? SqFtMax      { get; set; }   // size.interior.imperial.value <=
    public double? AcresMin     { get; set; }   // size.lot.imperial.value >=
    public double? AcresMax     { get; set; }   // size.lot.imperial.value <=
    public string? PropertyType { get; set; }   // features.propertyType exact
    /// <summary>Comma-separated amenity values matching features.popularFeatures.</summary>
    public string? Amenities    { get; set; }
    public string? OrderBy       { get; set; } = "dateAdded";
    public bool    Asc           { get; set; } = false;
    /// <summary>
    /// Semicolon-separated location filters. Each entry is "es.field.path:value".
    /// Multiple values use OR logic.
    /// </summary>
    public string? Location      { get; set; }
}

public class ListingSearchResult
{
    public int                  Total    { get; set; }
    public int                  From     { get; set; }
    public List<ListingDocument> Items   { get; set; } = [];
}

public class ListingSearchFilters
{
    public List<string> PropertyTypes  { get; set; } = [];
    public List<string> MarketStatuses { get; set; } = [];
    public List<string> Channels       { get; set; } = [];
    public List<string> DataSources    { get; set; } = [];
}
