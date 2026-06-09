// Response models matching the IMyListing / IListingsResponse shapes
// expected by crm.react.velocity (the legacy Next.js app).
//
// Field names and types intentionally match the TypeScript interfaces in:
//   crm.react.velocity/interfaces/components/IMyListings.ts
//   crm.react.velocity/interfaces/components/IEnterListingsByStatus.ts
//
// The legacy app reads these as flat JSON objects with string fields
// (even numeric-looking values are sent as strings to match the legacy
// ListingES serialisation from the old .NET backend).
//
// Fields marked TODO are sourced from sub-systems not yet migrated
// (property websites, drip campaigns, seller CRM link, etc.).
// They are included in the model so the frontend never sees undefined —
// they return null/empty until the corresponding module is built.

namespace VelocityCRM.Core.Legacy;

// ── Outer envelope (matches legacy IViewMyListings) ────────────────────────────
public class LegacyListingsEnvelope
{
    public bool     Status               { get; set; } = true;
    public string?  Message              { get; set; }
    public LegacyListingsData? Data      { get; set; }
    public object?  SerializedProperties { get; set; }
}

public class LegacyListingsData
{
    public int                      TotalListingCount { get; set; }
    public IList<LegacyMyListing>   Listings          { get; set; } = [];
}

// ── Main listing row ───────────────────────────────────────────────────────────
// All numeric / bool values are serialised as strings to match the original
// ListingES serialisation. Nullable strings serialise to null (not "null").
public class LegacyMyListing
{
    // ── Identity ────────────────────────────────────────────────────────────
    public string? IdListing           { get; set; }
    public string? IdActiveListing     { get; set; }
    public string? IdMLS               { get; set; }
    public string? IdWeb               { get; set; }
    public string? IdBroker            { get; set; }
    public string? IdClient            { get; set; }

    // ── Address ─────────────────────────────────────────────────────────────
    public string? Address             { get; set; }
    public string? AddressDisplay      { get; set; }
    public string? AddressFormatted    { get; set; }
    public string? AddrDisplay         { get; set; }
    public string? AddrCity            { get; set; }
    public string? AddrState           { get; set; }
    public string? AddrStateAbbr       { get; set; }
    public string? AddrZip             { get; set; }
    public string? ZipCode             { get; set; }
    public string? AddrCountry         { get; set; }
    public string? NameCountryISO3     { get; set; }
    public string? AddrCounty          { get; set; }
    public string? AddrCountyPrimary   { get; set; }
    public string? AddrNeighborhood    { get; set; }
    public string? AddrNeighborhoodPrimary { get; set; }
    public string? AddrCrossStreet     { get; set; }
    public string? Neighborhood        { get; set; }
    public string? Subdivision         { get; set; }
    public string? UnitAptId           { get; set; }
    public string? BuildingName        { get; set; }
    public string? GeoLatLng           { get; set; }

    // ── Pricing ─────────────────────────────────────────────────────────────
    public string? Price               { get; set; }
    public string? PriceDisplay        { get; set; }
    public double? PriceLocal          { get; set; }
    public string? PriceLocalFormatted { get; set; }
    public string? PriceLocalCurrency  { get; set; }
    public double? PriceUnformatted    { get; set; }

    // Legacy fee/tax fields (calculated from price as estimates until real data available)
    public string? RealEstateTaxAnnual            { get; set; }
    public string? RealEstateTaxAnnualLocal       { get; set; }
    public double? RealEstateTaxAnnualUnformatted { get; set; }
    public string? RealEstateTaxMonthly           { get; set; }
    public string? RealEstateTaxMonthlyLocal      { get; set; }
    public double? RealEstateTaxMonthlyUnformatted{ get; set; }
    public string? MonthlyCCMaintenance           { get; set; }
    public double? MonthlyCCMaintenanceUnformatted{ get; set; }

    // ── Property specs ───────────────────────────────────────────────────────
    public string? Bedroom              { get; set; }
    public string? BathsFull            { get; set; }
    public string? BathsPartial         { get; set; }
    public string? BathsCombined        { get; set; }
    public string? BathsHalf            { get; set; }
    public string? SqFeetInteriorDisplay{ get; set; }
    public string? SqMeterInteriorDisplay{ get; set; }
    public string? SqFootAveragePrice   { get; set; }
    public string? LotAcreage           { get; set; }
    public string? LotSizeDisplay       { get; set; }
    public string? BuiltYear            { get; set; }
    public string? AreaDescription      { get; set; }
    public string? Inclusions           { get; set; }

    // ── Classification ────────────────────────────────────────────────────────
    public string? Channel              { get; set; }
    public string? Category             { get; set; }
    public string? RecordType           { get; set; }
    public int     CodeMarketStatus     { get; set; }
    public string? DecodeMarketStatus   { get; set; }
    public string? DecodePropertyType   { get; set; }
    public string? DecodeConstructionType { get; set; }
    public string? DecodeCoolingType    { get; set; }
    public string? DecodeListingDescriptionType { get; set; }
    public string? DecodeOptions        { get; set; }
    public string? DecodeParking        { get; set; }
    public string? DecodePopularFeature { get; set; }
    public string[]? StatusFlags        { get; set; }

    // ── Dates ────────────────────────────────────────────────────────────────
    public string? DateAdded            { get; set; }
    public string? DateNewGTS           { get; set; }
    public string? DateLastUpdated      { get; set; }
    public string? DateNewSource        { get; set; }
    public string? SoldOrRentedDate     { get; set; }
    public string? ExpirationDate       { get; set; }
    public int     DaysOnMarket         { get; set; }
    public string? PostedDaysAgo        { get; set; }
    public bool    Expired              { get; set; }

    // ── Media ────────────────────────────────────────────────────────────────
    public string? PropertyThumbnail    { get; set; }
    public string? PropertyThumbnailEncoded { get; set; }
    public IList<LegacyPhoto>? Photos   { get; set; }
    public IList<LegacyPhoto>? PhotosUrlEncoded { get; set; }
    public IList<LegacyPhoto>? Floorplans { get; set; }
    public string? VirtualTour          { get; set; }
    public string? VirtualTour3D        { get; set; }
    public string? VideoTour            { get; set; }
    public string? VideoEmbedCode       { get; set; }

    // ── Description ─────────────────────────────────────────────────────────
    public string? CommentsLong         { get; set; }
    public string? CommentsShort        { get; set; }
    public string? CommentsAlternative  { get; set; }
    public string? CommentsAlternativeShort { get; set; }

    // ── Open Houses ──────────────────────────────────────────────────────────
    public string[]? OpenHouse          { get; set; }
    public string[]? OpenHouseCustom    { get; set; }
    public string? OpenHouseDate        { get; set; }
    public string? OpenHouseDate2       { get; set; }
    public string? OpenHouseDate3       { get; set; }
    public string? OpenHouseDate4       { get; set; }
    public string? OpenHouseTime        { get; set; }
    public string? OpenHouseTime2       { get; set; }
    public string? OpenHouseTime3       { get; set; }
    public string? OpenHouseTime4       { get; set; }

    // ── Agent / contact info ─────────────────────────────────────────────────
    public string? Account              { get; set; }
    public string? IdAgents             { get; set; }   // comma-separated agent IDs
    public string? IdAgentsShared       { get; set; }   // comma-separated

    // Agent directory arrays (parallel arrays, indexed)
    public string? AgentDirectoryNames       { get; set; }  // comma-separated
    public string? AgentDirectoryEmails      { get; set; }
    public string? AgentDirectoryPhonePrimaries   { get; set; }
    public string? AgentDirectoryPhoneSecondaries { get; set; }
    public string? AgentDirectoryAddress1s   { get; set; }
    public string? AgentDirectoryAddress2s   { get; set; }
    public string? AgentDirectoryTitles      { get; set; }
    public string? AgentDirectorySubDomains  { get; set; }
    public string? AgentDirectoryEmail       { get; set; } // primary
    public string? AgentDirectoryName        { get; set; } // primary

    // Contact arrays
    public string? ContactNames         { get; set; }
    public string? ContactEmails        { get; set; }
    public string? ContactPhonePrimaries { get; set; }
    public string? ContactPhoneSecondaries { get; set; }
    public string? ContactPhotos        { get; set; }

    // Primary contact (seller/owner)
    public string? PrimaryContactName   { get; set; }
    public string? PrimaryContactEmail  { get; set; }
    public string? PrimaryContactPhone  { get; set; }
    public string? PrimaryContactPhoto  { get; set; }

    // Seller
    public string? SellerName           { get; set; }   // TODO: from CRM contacts
    public int?    SellerIdContact      { get; set; }   // TODO: from CRM contacts

    // Broker
    public string? BrokerName           { get; set; }
    public string? BrokerEmails         { get; set; }
    public string? BrokerPhonePrimary   { get; set; }
    public string? BrokerPhoneSecondary { get; set; }

    // Advertiser
    public string? AdvertiserName       { get; set; }
    public string? AdvertiserLogo       { get; set; }

    // ── CRM / website ────────────────────────────────────────────────────────
    public string? SeoURL               { get; set; }
    public string? PropertyWebsiteURL   { get; set; }
    public bool?   IsPropertyWebsiteAvailable { get; set; }  // TODO: property websites module
    public bool    IsBrokerListing      { get; set; }
    public bool?   IsManuallyEntered    { get; set; }
    public string? AccountEmailBCC      { get; set; }
    public string? AccountEmailLeadType { get; set; }

    // Drip campaigns (TODO: campaigns module)
    public string[]? DripMarketingCampaigns { get; set; }
}

// ── Photo (matches legacy List<KeyValuePair<int, string>>) ────────────────────
// The legacy API serialised photos as objects with Key (order) and Value (URL).
public class LegacyPhoto
{
    public int    Key   { get; set; }   // display order / sequence
    public string Value { get; set; } = "";
}
