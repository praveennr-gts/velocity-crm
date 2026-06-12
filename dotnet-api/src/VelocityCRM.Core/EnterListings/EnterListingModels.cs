// Models for the Enter Listings module — broker/agent manually entered listings.
// These listings are stored in PostgreSQL and flow through a review process
// before being published to Elasticsearch.
//
// Response shapes match the IListingsResponse / IEnterListingInfo TypeScript
// interfaces in crm.react.velocity so the Next.js components work unchanged.

namespace VelocityCRM.Core.EnterListings;

// ── Reference/config option types ─────────────────────────────────────────

public record ListingTypeOption(int IdListingType, string Name);
public record ListingStatusOption(int IdListingStatus, string Name);
public record PropertyTypeOption(int IdPropertyType, string Name);
public record FinancialTimePeriodOption(int IdTimePeriod, string Name);
public record OpenhouseTimeOption(int IdTime, string Name);
public record OpenhouseTypeOption(int IdOpenhouseType, string Name);
public record PhoneTypeOption(int IdPhoneType, string Name);
public record RepresentationOption(int IdRepresentation, string Name);
public record AmenitiesCategoryOption(int IdAmenitiesCategory, string AmenitiesCategoryName);
public record AmenityOption(int IdAmenities, string AmenitiesName, int IdAmenitiesCategory, bool IsActive);
public record RecentlyEnteredLocation(string? AddrCountry, string? AddrCity, string? AddrState);

// ── Enter listing options (GetEnterListingOptions response) ────────────────

public class EnterListingOptions
{
    public List<ListingTypeOption>          ListingTypes          { get; set; } = [];
    public List<ListingStatusOption>        ListingStatuses       { get; set; } = [];
    public List<PropertyTypeOption>         ListingPropertyTypes  { get; set; } = [];
    public List<FinancialTimePeriodOption>  FinancialTimePeriods  { get; set; } = [];
    public List<OpenhouseTimeOption>        OpenhouseTimes        { get; set; } = [];
    public List<OpenhouseTypeOption>        OpenhouseTypes        { get; set; } = [];
    public List<PhoneTypeOption>            PhoneTypes            { get; set; } = [];
    public List<RepresentationOption>       Representations       { get; set; } = [];
    public List<AmenitiesCategoryOption>    AmenitiesCategories   { get; set; } = [];
    public RecentlyEnteredLocation?         RecentlyEnteredLocation { get; set; }
}

// ── Enter listing agent ────────────────────────────────────────────────────

public class EnterListingAgent
{
    public int?    IdAgentsNo        { get; set; }
    public string? IdAgent           { get; set; }
    public string? AgentName         { get; set; }
    public string? Email             { get; set; }
    public string? Phone1            { get; set; }
    public string? Phone2            { get; set; }
    public int?    IdPhone1Type      { get; set; }
    public int?    IdPhone2Type      { get; set; }
    public int?    IdRepresentation  { get; set; }
    public int?    IdAppUser         { get; set; }
    public bool    Primary           { get; set; }
}

// ── Enter listing open house ───────────────────────────────────────────────

public class EnterListingOpenHouse
{
    public int?    IdOpenhousesNo    { get; set; }
    public string? OpenHouseDate     { get; set; }
    public int?    IdOpenHouseTime   { get; set; }
    public int?    IdOpenHouseType   { get; set; }
    public string? OpenHouseTime     { get; set; }
    public string? OpenHouseUrl      { get; set; }
}

// ── Enter listing multimedia ───────────────────────────────────────────────

public class EnterListingMultimedia
{
    public int    Id              { get; set; }
    public string Path            { get; set; } = "";
    public int    Type            { get; set; } = 1;   // 1=Photo 4=FloorPlan 16=VirtualTour 32=Video
    public int    OrderNo         { get; set; }
    public string? Caption        { get; set; }
    public string? Title          { get; set; }
    public string? UploaderAppUserId  { get; set; }
    public string? UploaderAppUserName { get; set; }
    public string? UploadedDate   { get; set; }
}

// ── Main enter listing record ──────────────────────────────────────────────

public class EnterListing
{
    public int     Id                    { get; set; }
    public int?    IdAccountGroup        { get; set; }
    public int?    IdAccount             { get; set; }
    public int?    IdListingType         { get; set; }
    public int     IdListingStatus       { get; set; }
    public int?    IdPropertyType        { get; set; }
    public string? IdListing             { get; set; }
    public string? IdMLS                 { get; set; }
    public string? Address               { get; set; }
    public string? UnitAptId             { get; set; }
    public string? AddrDisplay           { get; set; }
    public string? AddrCountry           { get; set; }
    public string? AddrCity              { get; set; }
    public string? AddrState             { get; set; }
    public string? AddrStateAbbr         { get; set; }
    public string? AddrZip               { get; set; }
    public string? AddrNeighborhood      { get; set; }
    public string? Subdivision           { get; set; }
    public int?    BuiltYear             { get; set; }
    public string? BuildingName          { get; set; }
    public string? AddrCountryIdRegion   { get; set; }
    public string? AddrCityIdRegion      { get; set; }
    public string? AddrStateIdRegion     { get; set; }
    public string? AddrZipIdRegion       { get; set; }
    public string? AddrNeighborhoodIdRegion { get; set; }
    public decimal? Price                { get; set; }
    public decimal? ListedPrice          { get; set; }
    public decimal? SoldPrice            { get; set; }
    public string?  SoldDate             { get; set; }
    public decimal? RealEstateTaxAnnual  { get; set; }
    public decimal? RealEstateTaxMonthly { get; set; }
    public int?    Bedroom               { get; set; }
    public int?    BathsFull             { get; set; }
    public int?    BathsPartial          { get; set; }
    public int?    SqFeetInterior        { get; set; }
    public decimal? LotAcreage           { get; set; }
    public int?    RoomsTotal            { get; set; }
    public string? AreaDescription       { get; set; }
    public string? SchoolDistrictId      { get; set; }
    public string? SchoolElementary      { get; set; }
    public string? SchoolMiddle          { get; set; }
    public string? SchoolHigh            { get; set; }
    public int?    IdFinancialTimePeriod { get; set; }
    public int?    IdLanguage            { get; set; }
    public int     ProcessStatus         { get; set; }
    public string? ProcessStatusName     { get; set; }
    public string? DateCreated           { get; set; }
    public string? DateLastUpdated       { get; set; }
    // Collections
    public List<EnterListingAgent>      EnterListingsAgents     { get; set; } = [];
    public List<EnterListingOpenHouse>  EnterListingsOpenHouses { get; set; } = [];
    public List<EnterListingMultimedia> EnterListingsMultimedia { get; set; } = [];
    public List<int>                    IdAmenities             { get; set; } = [];
}

// ── Save request ───────────────────────────────────────────────────────────

public class SaveEnterListingRequest
{
    public int?    Id                    { get; set; }  // null = create, non-null = update
    public int?    IdListingType         { get; set; }
    public int?    IdListingStatus       { get; set; }
    public int?    IdPropertyType        { get; set; }
    public string? IdMLS                 { get; set; }
    public string? Address               { get; set; }
    public string? UnitAptId             { get; set; }
    public string? AddrDisplay           { get; set; }
    public string? AddrCountry           { get; set; }
    public string? AddrCity              { get; set; }
    public string? AddrState             { get; set; }
    public string? AddrStateAbbr         { get; set; }
    public string? AddrZip               { get; set; }
    public string? AddrNeighborhood      { get; set; }
    public string? Subdivision           { get; set; }
    public int?    BuiltYear             { get; set; }
    public string? BuildingName          { get; set; }
    public string? AddrCountryIdRegion   { get; set; }
    public string? AddrCityIdRegion      { get; set; }
    public string? AddrStateIdRegion     { get; set; }
    public string? AddrZipIdRegion       { get; set; }
    public string? AddrNeighborhoodIdRegion { get; set; }
    public decimal? Price                { get; set; }
    public decimal? ListedPrice          { get; set; }
    public decimal? SoldPrice            { get; set; }
    public string?  SoldDate             { get; set; }
    public decimal? RealEstateTaxAnnual  { get; set; }
    public decimal? RealEstateTaxMonthly { get; set; }
    public int?    Bedroom               { get; set; }
    public int?    BathsFull             { get; set; }
    public int?    BathsPartial          { get; set; }
    public int?    SqFeetInterior        { get; set; }
    public decimal? LotAcreage           { get; set; }
    public int?    RoomsTotal            { get; set; }
    public string? AreaDescription       { get; set; }
    public string? SchoolDistrictId      { get; set; }
    public string? SchoolElementary      { get; set; }
    public string? SchoolMiddle          { get; set; }
    public string? SchoolHigh            { get; set; }
    public int?    IdFinancialTimePeriod { get; set; }
    public int?    IdLanguage            { get; set; }
    public List<EnterListingAgent>      EnterListingsAgents     { get; set; } = [];
    public List<EnterListingOpenHouse>  EnterListingsOpenHouses { get; set; } = [];
    public List<int>                    IdAmenities             { get; set; } = [];
}

// ── List response envelope (matches legacy IGetEnterListingsByStatus) ──────

public class EnterListingsEnvelope
{
    public bool   Status               { get; set; } = true;
    public string? Message             { get; set; }
    public EnterListingsData? Data     { get; set; }
    public object? SerializedProperties { get; set; }
}

public class EnterListingsData
{
    public int               TotalListingCount { get; set; }
    public List<EnterListing> Listings         { get; set; } = [];
}

// ── Options envelope ───────────────────────────────────────────────────────

public class EnterListingOptionsEnvelope
{
    public bool   Status               { get; set; } = true;
    public string? Message             { get; set; }
    public EnterListingOptionsData? Data { get; set; }
}

public class EnterListingOptionsData
{
    public EnterListingOptions? EnterListingOptions { get; set; }
}

// ── Amenities envelope ─────────────────────────────────────────────────────

public class AmenitiesEnvelope
{
    public bool   Status               { get; set; } = true;
    public string? Message             { get; set; }
    public AmenitiesData? Data         { get; set; }
}

public class AmenitiesData
{
    public List<AmenityOption> Amenities { get; set; } = [];
}
