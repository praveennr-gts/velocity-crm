// Maps our internal ListingDocument (from Elasticsearch) to the
// LegacyMyListing shape expected by crm.react.velocity.
//
// Mapping strategy:
//   - Direct fields: copied verbatim where names align
//   - Derived fields: price/sqft formatting, days-on-market, combined baths
//   - Agent fields: pulled from Agents[] collection and formatted as
//     comma-separated strings (legacy parallel-array pattern)
//   - TODO fields: return null until the backing module is built

using VelocityCRM.Core.Listings;

namespace VelocityCRM.Core.Legacy;

public static class LegacyListingMapper
{
    public static LegacyMyListing FromListingDocument(ListingDocument doc)
    {
        var addr  = doc.Address;
        var feat  = doc.Features;
        var price = doc.Price;
        var size  = doc.Size;
        var media = doc.Media;
        var meta  = doc.Meta;
        var adv   = doc.Advertiser;

        // ── Price formatting ─────────────────────────────────────────────────
        var priceVal    = price?.Value ?? 0;
        var priceDisp   = priceVal > 0 ? $"${priceVal:N0}" : null;
        var sqft        = (int)(size?.InteriorSqFt ?? 0);
        var ppsf        = sqft > 0 && priceVal > 0
                              ? Math.Round(priceVal / sqft, 0)
                              : 0;

        // ── Days on market ───────────────────────────────────────────────────
        int daysOnMarket = 0;
        if (meta?.DateAdded != null)
            daysOnMarket = Math.Max(0, (int)(DateTime.UtcNow - meta.DateAdded.Value).TotalDays);

        bool expired = false;

        // ── Photos (KeyValuePair pattern) ────────────────────────────────────
        var photos = (media?.Photos ?? [])
            .Select((url, i) => new LegacyPhoto { Key = i + 1, Value = url })
            .ToList();
        var thumbnail = media?.Thumbnail ?? photos.FirstOrDefault()?.Value;

        // ── Agent arrays ─────────────────────────────────────────────────────
        var agents = doc.Agents ?? [];
        var agentNames  = string.Join(",", agents.Select(a => a.Name ?? ""));
        var agentIds    = string.Join(",", agents.Select(a => a.Id ?? ""));
        var primaryAgent = agents.FirstOrDefault();

        // ── Open Houses ──────────────────────────────────────────────────────
        var oh       = doc.OpenHouses ?? [];
        var ohArr    = oh.Select((o, i) => $"{o.From:yyyy-MM-dd} {o.From:HH:mm} - {o.To:HH:mm}").ToArray();
        var ohDates  = oh.Select(o => o.From?.ToString("MM/dd/yyyy") ?? "").ToArray();
        var ohTimes  = oh.Select(o => o.From.HasValue && o.To.HasValue
                                      ? $"{o.From:hh:mm tt} - {o.To:hh:mm tt}"
                                      : "").ToArray();

        // ── Shared agents ────────────────────────────────────────────────────
        var sharedIds = meta?.IdAgentsShared != null
            ? string.Join(",", meta.IdAgentsShared)
            : null;

        // ── Property type ─────────────────────────────────────────────────────
        var propType = feat?.PropertyType
                    ?? feat?.PropertyTypes?.FirstOrDefault();

        return new LegacyMyListing
        {
            // Identity
            IdListing       = doc.Id,
            IdActiveListing = doc.Id,
            IdMLS           = meta?.MlsId,
            IdWeb           = meta?.IdWeb?.FirstOrDefault(),
            IdClient        = null,   // resolved at controller level

            // Address
            Address              = addr?.Street,
            AddressDisplay       = addr?.Full ?? addr?.Street,
            AddressFormatted     = addr?.Full ?? addr?.Street,
            AddrDisplay          = addr?.Full ?? addr?.Street,
            AddrCity             = addr?.City,
            AddrState            = addr?.State,
            AddrStateAbbr        = addr?.StateAbbr,
            AddrZip              = addr?.Zip,
            ZipCode              = addr?.Zip,
            AddrCountry          = addr?.Country,
            AddrCounty           = addr?.County,
            Subdivision          = null,
            BuildingName         = null,
            GeoLatLng            = addr?.Latitude.HasValue == true && addr?.Longitude.HasValue == true
                                       ? $"{addr.Latitude},{addr.Longitude}"
                                       : null,

            // Pricing
            Price                     = priceDisp,
            PriceDisplay              = priceDisp,
            PriceLocal                = priceVal,
            PriceLocalFormatted       = priceDisp,
            PriceLocalCurrency        = "USD",
            PriceUnformatted          = priceVal,

            // Tax estimates (≈0.04% monthly, 0.5% annual — placeholder until real data)
            RealEstateTaxMonthly           = priceVal > 0 ? $"${priceVal * 0.0004:N0}" : null,
            RealEstateTaxMonthlyUnformatted= priceVal > 0 ? Math.Round(priceVal * 0.0004, 2) : 0,
            RealEstateTaxAnnual            = priceVal > 0 ? $"${priceVal * 0.005:N0}" : null,
            RealEstateTaxAnnualUnformatted = priceVal > 0 ? Math.Round(priceVal * 0.005, 2) : 0,

            // Property specs
            Bedroom               = feat?.Bedrooms?.ToString(),
            BathsFull             = feat?.BathsFull?.ToString(),
            BathsPartial          = feat?.BathsPartial?.ToString(),
            BathsCombined         = feat?.BathsCombined?.ToString()
                                    ?? (feat?.BathsFull + feat?.BathsPartial)?.ToString(),
            SqFeetInteriorDisplay = sqft > 0 ? $"{sqft:N0}" : null,
            SqFootAveragePrice    = ppsf > 0 ? $"${ppsf:N0}" : null,
            LotAcreage            = size?.LotAcres?.ToString("F2"),
            LotSizeDisplay        = size?.LotAcres > 0 ? $"{size.LotAcres:F2} acres" : null,

            // Classification
            Channel               = "Sales",
            CodeMarketStatus      = 0,
            DecodeMarketStatus    = doc.MarketStatus,
            DecodePropertyType    = propType,
            StatusFlags           = doc.Flags?.Status?.ToArray(),
            Expired               = expired,
            DaysOnMarket          = daysOnMarket,
            PostedDaysAgo         = daysOnMarket > 0 ? $"{daysOnMarket}" : "0",

            // Dates
            DateAdded        = meta?.DateAdded?.ToString("MM/dd/yyyy"),
            DateLastUpdated  = meta?.DateLastUpdated?.ToString("MM/dd/yyyy"),
            DateNewSource    = meta?.DateAdded?.ToString("MM/dd/yyyy"),

            // Media
            PropertyThumbnail = thumbnail,
            Photos            = photos.Count > 0 ? photos : null,
            VirtualTour       = media?.VirtualTour,
            VideoTour         = media?.VideoTour,

            // Description
            CommentsLong  = doc.Description,
            CommentsShort = doc.Description?.Length > 200
                                ? doc.Description[..200] + "…"
                                : doc.Description,

            // Open houses
            OpenHouse     = ohArr.Length > 0 ? ohArr : null,
            OpenHouseDate = ohDates.Length > 0 ? ohDates[0] : null,
            OpenHouseDate2= ohDates.Length > 1 ? ohDates[1] : null,
            OpenHouseDate3= ohDates.Length > 2 ? ohDates[2] : null,
            OpenHouseDate4= ohDates.Length > 3 ? ohDates[3] : null,
            OpenHouseTime = ohTimes.Length > 0 ? ohTimes[0] : null,
            OpenHouseTime2= ohTimes.Length > 1 ? ohTimes[1] : null,
            OpenHouseTime3= ohTimes.Length > 2 ? ohTimes[2] : null,
            OpenHouseTime4= ohTimes.Length > 3 ? ohTimes[3] : null,

            // Agent directory (parallel arrays — comma-separated)
            IdAgents                    = agentIds,
            IdAgentsShared              = sharedIds,
            AgentDirectoryName          = primaryAgent?.Name,
            AgentDirectoryNames         = agentNames,
            AgentDirectoryEmails        = null,   // TODO: agent emails from our agents table
            AgentDirectoryPhonePrimaries= null,   // TODO: agent phones from our agents table

            // Primary contact
            PrimaryContactName  = primaryAgent?.Name,

            // Advertiser / broker
            AdvertiserName      = adv?.Name,

            // CRM fields
            IsBrokerListing           = false,
            IsManuallyEntered         = false,
            IsPropertyWebsiteAvailable= false,  // TODO: property websites module
        };
    }

    /// <summary>
    /// Enrich a mapped listing with agent profile data from the database.
    /// Call after the initial ES→LegacyMyListing mapping.
    /// </summary>
    public static void EnrichWithAgentProfile(
        LegacyMyListing listing,
        string? agentPhone,
        string? agentProfileImageUrl,
        string? agentTitle)
    {
        if (!string.IsNullOrEmpty(agentPhone))
        {
            listing.AgentDirectoryPhonePrimaries = agentPhone;
            listing.ContactPhonePrimaries        = agentPhone;
        }
        if (!string.IsNullOrEmpty(agentProfileImageUrl))
            listing.ContactPhotos = agentProfileImageUrl;
        if (!string.IsNullOrEmpty(agentTitle))
            listing.AgentDirectoryTitles = agentTitle;
    }
}
