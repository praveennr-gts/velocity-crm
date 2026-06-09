// EnterListingsController — manually entered listings management.
//
// Serves crm.react.velocity's listing manager pages:
//   /mylistingmanagernew  (inactive listings tab)
//   /enterlisting         (create/edit listing form)
//
// Routes mirror the legacy EnterListingsHandler.ashx actions:
//   GET    /api/enter-listings                  → GetEnterListingsByStatus
//   GET    /api/enter-listings/options          → GetEnterListingOptions
//   GET    /api/enter-listings/amenities        → GetAmenities
//   GET    /api/enter-listings/{id}             → GetEnterListingById
//   GET    /api/enter-listings/mls-check        → CheckMLSIdExists
//   POST   /api/enter-listings                  → SaveEnterListing (create)
//   PUT    /api/enter-listings/{id}             → SaveEnterListing (update)
//   DELETE /api/enter-listings/{id}             → DeleteInactiveListing

using Dapper;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.EnterListings;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/enter-listings")]
public class EnterListingsController(
    IConfiguration      config,
    DbConnectionFactory db) : ControllerBase
{
    // ── Auth ─────────────────────────────────────────────────────────────────

    private bool IsAuthorised()
    {
        var key = config["LegacyApi:ServiceKey"];
        if (!string.IsNullOrEmpty(key))
        {
            Request.Headers.TryGetValue("X-Service-Key", out var provided);
            if (provided == key) return true;
        }
        if (User.Identity?.IsAuthenticated == true) return true;
        if (!string.IsNullOrEmpty(Request.Headers["X-Dev-Agent-Id"].FirstOrDefault())) return true;
        return false;
    }

    private (Guid AgentId, Guid OrgId) GetActorIds()
    {
        var sub = User.FindFirst("sub")?.Value
               ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
               ?? Request.Headers["X-Dev-Agent-Id"].FirstOrDefault();
        var org = User.FindFirst("org_id")?.Value
               ?? Request.Headers["X-Dev-Org-Id"].FirstOrDefault();
        return (
            Guid.TryParse(sub, out var a) ? a : Guid.Empty,
            Guid.TryParse(org, out var o) ? o : Guid.Empty
        );
    }

    // ── GET /api/enter-listings/options ───────────────────────────────────────

    [HttpGet("options")]
    public async Task<IActionResult> GetOptions()
    {
        if (!IsAuthorised()) return Unauthorized();
        using var conn = db.Create();
        var (agentId, _) = GetActorIds();

        var opts = new EnterListingOptions
        {
            ListingTypes         = (await conn.QueryAsync<ListingTypeOption>(
                "SELECT id AS IdListingType, name AS Name FROM el_listing_types ORDER BY id")).AsList(),
            ListingStatuses      = (await conn.QueryAsync<ListingStatusOption>(
                "SELECT id AS IdListingStatus, name AS Name FROM el_listing_statuses ORDER BY id")).AsList(),
            ListingPropertyTypes = (await conn.QueryAsync<PropertyTypeOption>(
                "SELECT id AS IdPropertyType, name AS Name FROM el_property_types ORDER BY id")).AsList(),
            FinancialTimePeriods = (await conn.QueryAsync<FinancialTimePeriodOption>(
                "SELECT id AS IdTimePeriod, name AS Name FROM el_financial_time_periods ORDER BY id")).AsList(),
            OpenhouseTimes       = (await conn.QueryAsync<OpenhouseTimeOption>(
                "SELECT id AS IdTime, name AS Name FROM el_openhouse_times ORDER BY id")).AsList(),
            OpenhouseTypes       = (await conn.QueryAsync<OpenhouseTypeOption>(
                "SELECT id AS IdOpenhouseType, name AS Name FROM el_openhouse_types ORDER BY id")).AsList(),
            PhoneTypes           = (await conn.QueryAsync<PhoneTypeOption>(
                "SELECT id AS IdPhoneType, name AS Name FROM el_phone_types ORDER BY id")).AsList(),
            Representations      = (await conn.QueryAsync<RepresentationOption>(
                "SELECT id AS IdRepresentation, name AS Name FROM el_representations ORDER BY id")).AsList(),
            AmenitiesCategories  = (await conn.QueryAsync<AmenitiesCategoryOption>(
                "SELECT id AS IdAmenitiesCategory, name AS AmenitiesCategoryName FROM el_amenities_categories ORDER BY id")).AsList(),
        };

        // Recently entered location for pre-filling address fields
        var recent = await conn.QueryFirstOrDefaultAsync<RecentlyEnteredLocation>(@"
            SELECT addr_country AS AddrCountry, addr_city AS AddrCity, addr_state AS AddrState
            FROM   enter_listings
            WHERE  agent_id = @agentId AND deleted_at IS NULL
            ORDER  BY date_created DESC LIMIT 1", new { agentId });
        opts.RecentlyEnteredLocation = recent;

        return Ok(new EnterListingOptionsEnvelope { Data = new() { EnterListingOptions = opts } });
    }

    // ── GET /api/enter-listings/amenities?listingId= ──────────────────────────

    [HttpGet("amenities")]
    public async Task<IActionResult> GetAmenities([FromQuery] int? listingId = null)
    {
        if (!IsAuthorised()) return Unauthorized();
        using var conn = db.Create();

        // Return all amenities; mark selected ones if a listing is provided
        var all = (await conn.QueryAsync<AmenityOption>(@"
            SELECT id AS IdAmenities, name AS AmenitiesName,
                   category_id AS IdAmenitiesCategory, is_active AS IsActive
            FROM   el_amenities
            WHERE  is_active = true
            ORDER  BY category_id, id")).AsList();

        if (listingId.HasValue)
        {
            var selected = (await conn.QueryAsync<int>(
                "SELECT amenity_id FROM enter_listing_amenities WHERE listing_id = @listingId",
                new { listingId })).ToHashSet();
            all = all.Select(a => a with { IsActive = selected.Contains(a.IdAmenities) }).ToList();
        }

        return Ok(new AmenitiesEnvelope { Data = new() { Amenities = all } });
    }

    // ── GET /api/enter-listings/mls-check?idMLS= ──────────────────────────────

    [HttpGet("mls-check")]
    public async Task<IActionResult> CheckMlsId([FromQuery] string idMLS)
    {
        if (!IsAuthorised()) return Unauthorized();
        var (agentId, orgId) = GetActorIds();
        using var conn = db.Create();
        var exists = await conn.ExecuteScalarAsync<bool>(@"
            SELECT COUNT(1) > 0
            FROM   enter_listings
            WHERE  org_id = @orgId AND id_mls = @idMLS AND deleted_at IS NULL",
            new { orgId, idMLS });
        return Ok(new { Status = true, Data = new { Exists = exists } });
    }

    // ── GET /api/enter-listings?status=2&from=0&to=10 ────────────────────────

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] int    status         = 2,
        [FromQuery] int    from           = 0,
        [FromQuery] int    to             = 10,
        [FromQuery] string? searchVal     = null,
        [FromQuery] string? searchKey     = null,
        [FromQuery] string? orderBy       = null,
        [FromQuery] bool   orderAscending = false)
    {
        if (!IsAuthorised()) return Unauthorized();
        var (agentId, orgId) = GetActorIds();
        using var conn = db.Create();

        var search  = !string.IsNullOrWhiteSpace(searchVal) ? $"%{searchVal.Trim()}%" : null;
        var orderSql = orderBy?.ToLower() switch
        {
            "price"     => "el.price",
            "address"   => "el.addr_display",
            "datecreated" => "el.date_created",
            _           => "el.date_created"
        };
        var dir = orderAscending ? "ASC" : "DESC";

        var count = await conn.ExecuteScalarAsync<int>(@"
            SELECT COUNT(*)
            FROM   enter_listings el
            WHERE  el.org_id = @orgId AND el.agent_id = @agentId
              AND  el.id_listing_status = @status
              AND  el.deleted_at IS NULL
              AND  (@search IS NULL OR el.addr_display ILIKE @search OR el.id_mls ILIKE @search)",
            new { orgId, agentId, status, search });

        var rows = (await conn.QueryAsync<dynamic>($@"
            SELECT el.*,
                   ls.name AS ProcessStatusName
            FROM   enter_listings el
            LEFT   JOIN el_listing_statuses ls ON ls.id = el.id_listing_status
            WHERE  el.org_id = @orgId AND el.agent_id = @agentId
              AND  el.id_listing_status = @status
              AND  el.deleted_at IS NULL
              AND  (@search IS NULL OR el.addr_display ILIKE @search OR el.id_mls ILIKE @search)
            ORDER  BY {orderSql} {dir}
            OFFSET @from LIMIT @size",
            new { orgId, agentId, status, search, from, size = Math.Max(1, to - from) }))
            .ToList();

        var listings = new List<EnterListing>();
        foreach (var row in rows)
        {
            var el = MapRow(row);
            await EnrichCollections(conn, el);
            listings.Add(el);
        }

        return Ok(new EnterListingsEnvelope
        {
            Data = new() { TotalListingCount = count, Listings = listings }
        });
    }

    // ── GET /api/enter-listings/{id} ──────────────────────────────────────────

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        if (!IsAuthorised()) return Unauthorized();
        var (agentId, orgId) = GetActorIds();
        using var conn = db.Create();

        var row = await conn.QueryFirstOrDefaultAsync<dynamic>(@"
            SELECT el.*, ls.name AS ProcessStatusName
            FROM   enter_listings el
            LEFT   JOIN el_listing_statuses ls ON ls.id = el.id_listing_status
            WHERE  el.id = @id AND el.org_id = @orgId AND el.agent_id = @agentId
              AND  el.deleted_at IS NULL",
            new { id, orgId, agentId });

        if (row is null) return NotFound();

        var el = MapRow(row);
        await EnrichCollections(conn, el);

        return Ok(new { Status = true, Data = new { EnterListing = el } });
    }

    // ── POST /api/enter-listings ──────────────────────────────────────────────

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveEnterListingRequest req)
    {
        if (!IsAuthorised()) return Unauthorized();
        var (agentId, orgId) = GetActorIds();
        using var conn = db.Create();

        var id = await conn.ExecuteScalarAsync<int>(@"
            INSERT INTO enter_listings (
                org_id, agent_id, id_listing_type, id_listing_status, id_property_type,
                id_mls, address, unit_apt_id, addr_display, addr_country, addr_city,
                addr_state, addr_state_abbr, addr_zip, addr_neighborhood, subdivision,
                built_year, building_name, addr_country_id_region, addr_city_id_region,
                addr_state_id_region, addr_zip_id_region, addr_neighborhood_id_region,
                price, listed_price, sold_price, sold_date,
                real_estate_tax_annual, real_estate_tax_monthly,
                bedroom, baths_full, baths_partial, sq_feet_interior,
                lot_acreage, rooms_total, area_description,
                school_district_id, school_elementary, school_middle, school_high,
                id_financial_time_period, id_language, process_status
            ) VALUES (
                @orgId, @agentId, @IdListingType, @IdListingStatus, @IdPropertyType,
                @IdMLS, @Address, @UnitAptId, @AddrDisplay, @AddrCountry, @AddrCity,
                @AddrState, @AddrStateAbbr, @AddrZip, @AddrNeighborhood, @Subdivision,
                @BuiltYear, @BuildingName, @AddrCountryIdRegion, @AddrCityIdRegion,
                @AddrStateIdRegion, @AddrZipIdRegion, @AddrNeighborhoodIdRegion,
                @Price, @ListedPrice, @SoldPrice,
                @SoldDate::date,
                @RealEstateTaxAnnual, @RealEstateTaxMonthly,
                @Bedroom, @BathsFull, @BathsPartial, @SqFeetInterior,
                @LotAcreage, @RoomsTotal, @AreaDescription,
                @SchoolDistrictId, @SchoolElementary, @SchoolMiddle, @SchoolHigh,
                @IdFinancialTimePeriod, @IdLanguage, 0
            ) RETURNING id",
            new { orgId, agentId,
                  req.IdListingType, IdListingStatus = req.IdListingStatus ?? 2,
                  req.IdPropertyType, req.IdMLS, req.Address, req.UnitAptId,
                  req.AddrDisplay, req.AddrCountry, req.AddrCity, req.AddrState,
                  req.AddrStateAbbr, req.AddrZip, req.AddrNeighborhood, req.Subdivision,
                  req.BuiltYear, req.BuildingName, req.AddrCountryIdRegion,
                  req.AddrCityIdRegion, req.AddrStateIdRegion, req.AddrZipIdRegion,
                  req.AddrNeighborhoodIdRegion, req.Price, req.ListedPrice,
                  req.SoldPrice, SoldDate = req.SoldDate,
                  req.RealEstateTaxAnnual, req.RealEstateTaxMonthly,
                  req.Bedroom, req.BathsFull, req.BathsPartial, req.SqFeetInterior,
                  req.LotAcreage, req.RoomsTotal, req.AreaDescription,
                  req.SchoolDistrictId, req.SchoolElementary, req.SchoolMiddle,
                  req.SchoolHigh, req.IdFinancialTimePeriod, req.IdLanguage });

        await SaveCollections(conn, id, req);
        return Ok(new { Status = true, Data = new { IdListing = id } });
    }

    // ── PUT /api/enter-listings/{id} ──────────────────────────────────────────

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] SaveEnterListingRequest req)
    {
        if (!IsAuthorised()) return Unauthorized();
        var (agentId, orgId) = GetActorIds();
        using var conn = db.Create();

        var affected = await conn.ExecuteAsync(@"
            UPDATE enter_listings SET
                id_listing_type = @IdListingType, id_listing_status = @IdListingStatus,
                id_property_type = @IdPropertyType, id_mls = @IdMLS,
                address = @Address, unit_apt_id = @UnitAptId, addr_display = @AddrDisplay,
                addr_country = @AddrCountry, addr_city = @AddrCity, addr_state = @AddrState,
                addr_state_abbr = @AddrStateAbbr, addr_zip = @AddrZip,
                addr_neighborhood = @AddrNeighborhood, subdivision = @Subdivision,
                built_year = @BuiltYear, building_name = @BuildingName,
                addr_country_id_region = @AddrCountryIdRegion,
                addr_city_id_region = @AddrCityIdRegion,
                addr_state_id_region = @AddrStateIdRegion,
                addr_zip_id_region = @AddrZipIdRegion,
                addr_neighborhood_id_region = @AddrNeighborhoodIdRegion,
                price = @Price, listed_price = @ListedPrice, sold_price = @SoldPrice,
                sold_date = @SoldDate::date,
                real_estate_tax_annual = @RealEstateTaxAnnual,
                real_estate_tax_monthly = @RealEstateTaxMonthly,
                bedroom = @Bedroom, baths_full = @BathsFull, baths_partial = @BathsPartial,
                sq_feet_interior = @SqFeetInterior, lot_acreage = @LotAcreage,
                rooms_total = @RoomsTotal, area_description = @AreaDescription,
                school_district_id = @SchoolDistrictId, school_elementary = @SchoolElementary,
                school_middle = @SchoolMiddle, school_high = @SchoolHigh,
                id_financial_time_period = @IdFinancialTimePeriod, id_language = @IdLanguage,
                date_last_updated = NOW()
            WHERE id = @id AND org_id = @orgId AND agent_id = @agentId AND deleted_at IS NULL",
            new { id, orgId, agentId,
                  req.IdListingType, IdListingStatus = req.IdListingStatus ?? 2,
                  req.IdPropertyType, req.IdMLS, req.Address, req.UnitAptId,
                  req.AddrDisplay, req.AddrCountry, req.AddrCity, req.AddrState,
                  req.AddrStateAbbr, req.AddrZip, req.AddrNeighborhood, req.Subdivision,
                  req.BuiltYear, req.BuildingName, req.AddrCountryIdRegion,
                  req.AddrCityIdRegion, req.AddrStateIdRegion, req.AddrZipIdRegion,
                  req.AddrNeighborhoodIdRegion, req.Price, req.ListedPrice,
                  req.SoldPrice, SoldDate = req.SoldDate,
                  req.RealEstateTaxAnnual, req.RealEstateTaxMonthly,
                  req.Bedroom, req.BathsFull, req.BathsPartial, req.SqFeetInterior,
                  req.LotAcreage, req.RoomsTotal, req.AreaDescription,
                  req.SchoolDistrictId, req.SchoolElementary, req.SchoolMiddle,
                  req.SchoolHigh, req.IdFinancialTimePeriod, req.IdLanguage });

        if (affected == 0) return NotFound();
        await SaveCollections(conn, id, req);
        return Ok(new { Status = true, Data = new { IdListing = id } });
    }

    // ── DELETE /api/enter-listings/{id} ───────────────────────────────────────

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (!IsAuthorised()) return Unauthorized();
        var (agentId, orgId) = GetActorIds();
        using var conn = db.Create();

        var affected = await conn.ExecuteAsync(@"
            UPDATE enter_listings SET deleted_at = NOW()
            WHERE  id = @id AND org_id = @orgId AND agent_id = @agentId
              AND  deleted_at IS NULL AND id_listing_status = 2",  // only inactive
            new { id, orgId, agentId });

        if (affected == 0) return NotFound("Listing not found or not deletable");
        return Ok(new { Status = true });
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private static EnterListing MapRow(dynamic row)
    {
        var d = (IDictionary<string, object?>)row;
        string? Get(string k) => d.TryGetValue(k, out var v) ? v?.ToString() : null;
        int? GetInt(string k) => d.TryGetValue(k, out var v) && v != null ? (int?)Convert.ToInt32(v) : null;
        decimal? GetDec(string k) => d.TryGetValue(k, out var v) && v != null ? (decimal?)Convert.ToDecimal(v) : null;

        return new EnterListing
        {
            Id                    = GetInt("id") ?? 0,
            IdListingType         = GetInt("id_listing_type"),
            IdListingStatus       = GetInt("id_listing_status") ?? 2,
            IdPropertyType        = GetInt("id_property_type"),
            IdListing             = Get("id_listing"),
            IdMLS                 = Get("id_mls"),
            Address               = Get("address"),
            UnitAptId             = Get("unit_apt_id"),
            AddrDisplay           = Get("addr_display"),
            AddrCountry           = Get("addr_country"),
            AddrCity              = Get("addr_city"),
            AddrState             = Get("addr_state"),
            AddrStateAbbr         = Get("addr_state_abbr"),
            AddrZip               = Get("addr_zip"),
            AddrNeighborhood      = Get("addr_neighborhood"),
            Subdivision           = Get("subdivision"),
            BuiltYear             = GetInt("built_year"),
            BuildingName          = Get("building_name"),
            AddrCountryIdRegion   = Get("addr_country_id_region"),
            AddrCityIdRegion      = Get("addr_city_id_region"),
            AddrStateIdRegion     = Get("addr_state_id_region"),
            AddrZipIdRegion       = Get("addr_zip_id_region"),
            AddrNeighborhoodIdRegion = Get("addr_neighborhood_id_region"),
            Price                 = GetDec("price"),
            ListedPrice           = GetDec("listed_price"),
            SoldPrice             = GetDec("sold_price"),
            SoldDate              = Get("sold_date"),
            RealEstateTaxAnnual   = GetDec("real_estate_tax_annual"),
            RealEstateTaxMonthly  = GetDec("real_estate_tax_monthly"),
            Bedroom               = GetInt("bedroom"),
            BathsFull             = GetInt("baths_full"),
            BathsPartial          = GetInt("baths_partial"),
            SqFeetInterior        = GetInt("sq_feet_interior"),
            LotAcreage            = GetDec("lot_acreage"),
            RoomsTotal            = GetInt("rooms_total"),
            AreaDescription       = Get("area_description"),
            SchoolDistrictId      = Get("school_district_id"),
            SchoolElementary      = Get("school_elementary"),
            SchoolMiddle          = Get("school_middle"),
            SchoolHigh            = Get("school_high"),
            IdFinancialTimePeriod = GetInt("id_financial_time_period"),
            IdLanguage            = GetInt("id_language"),
            ProcessStatus         = GetInt("process_status") ?? 0,
            ProcessStatusName     = Get("processstatusname"),
            DateCreated           = Get("date_created"),
            DateLastUpdated       = Get("date_last_updated"),
        };
    }

    private static async System.Threading.Tasks.Task EnrichCollections(
        System.Data.IDbConnection conn, EnterListing el)
    {
        el.EnterListingsAgents = (await conn.QueryAsync<EnterListingAgent>(@"
            SELECT id AS IdAgentsNo, id_agent AS IdAgent, agent_name AS AgentName,
                   email AS Email, phone_1 AS Phone1, phone_2 AS Phone2,
                   id_phone_1_type AS IdPhone1Type, id_phone_2_type AS IdPhone2Type,
                   id_representation AS IdRepresentation, id_app_user AS IdAppUser,
                   is_primary AS Primary
            FROM   enter_listing_agents WHERE listing_id = @id",
            new { id = el.Id })).AsList();

        el.EnterListingsOpenHouses = (await conn.QueryAsync<EnterListingOpenHouse>(@"
            SELECT id AS IdOpenhousesNo,
                   TO_CHAR(open_house_date, 'MM/DD/YYYY') AS OpenHouseDate,
                   id_open_house_time AS IdOpenHouseTime,
                   id_open_house_type AS IdOpenHouseType,
                   open_house_time_str AS OpenHouseTime,
                   open_house_url AS OpenHouseUrl
            FROM   enter_listing_open_houses WHERE listing_id = @id",
            new { id = el.Id })).AsList();

        el.EnterListingsMultimedia = (await conn.QueryAsync<EnterListingMultimedia>(@"
            SELECT id AS Id, path AS Path, type AS Type, order_no AS OrderNo,
                   caption AS Caption, title AS Title,
                   uploader_agent_id::text AS UploaderAppUserId,
                   TO_CHAR(uploaded_date, 'MM/DD/YYYY') AS UploadedDate
            FROM   enter_listing_multimedia
            WHERE  listing_id = @id ORDER BY type, order_no",
            new { id = el.Id })).AsList();

        el.IdAmenities = (await conn.QueryAsync<int>(
            "SELECT amenity_id FROM enter_listing_amenities WHERE listing_id = @id",
            new { id = el.Id })).AsList();
    }

    private static async System.Threading.Tasks.Task SaveCollections(
        System.Data.IDbConnection conn, int listingId, SaveEnterListingRequest req)
    {
        // Replace agents
        await conn.ExecuteAsync(
            "DELETE FROM enter_listing_agents WHERE listing_id = @listingId",
            new { listingId });
        foreach (var a in req.EnterListingsAgents)
        {
            await conn.ExecuteAsync(@"
                INSERT INTO enter_listing_agents
                    (listing_id, id_agent, agent_name, email, phone_1, phone_2,
                     id_phone_1_type, id_phone_2_type, id_representation, id_app_user, is_primary)
                VALUES
                    (@listingId, @IdAgent, @AgentName, @Email, @Phone1, @Phone2,
                     @IdPhone1Type, @IdPhone2Type, @IdRepresentation, @IdAppUser, @Primary)",
                new { listingId, a.IdAgent, a.AgentName, a.Email, a.Phone1, a.Phone2,
                      a.IdPhone1Type, a.IdPhone2Type, a.IdRepresentation, a.IdAppUser, a.Primary });
        }

        // Replace open houses
        await conn.ExecuteAsync(
            "DELETE FROM enter_listing_open_houses WHERE listing_id = @listingId",
            new { listingId });
        foreach (var oh in req.EnterListingsOpenHouses)
        {
            await conn.ExecuteAsync(@"
                INSERT INTO enter_listing_open_houses
                    (listing_id, open_house_date, id_open_house_time, id_open_house_type,
                     open_house_time_str, open_house_url)
                VALUES
                    (@listingId, @OpenHouseDate::date, @IdOpenHouseTime, @IdOpenHouseType,
                     @OpenHouseTime, @OpenHouseUrl)",
                new { listingId, OpenHouseDate = oh.OpenHouseDate,
                      oh.IdOpenHouseTime, oh.IdOpenHouseType,
                      oh.OpenHouseTime, oh.OpenHouseUrl });
        }

        // Replace amenities
        await conn.ExecuteAsync(
            "DELETE FROM enter_listing_amenities WHERE listing_id = @listingId",
            new { listingId });
        foreach (var amenityId in req.IdAmenities)
        {
            await conn.ExecuteAsync(
                "INSERT INTO enter_listing_amenities (listing_id, amenity_id) VALUES (@listingId, @amenityId) ON CONFLICT DO NOTHING",
                new { listingId, amenityId });
        }
    }
}
