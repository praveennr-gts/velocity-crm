using Dapper;
using VelocityCRM.Core.SeoGoogle;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.SeoGoogle;

public class SeoGoogleRepository(DbConnectionFactory db) : ISeoGoogleRepository
{
    private const string BrokerSeoColumns = """
        home_page_title             AS HomePageTitle,
        home_page_description       AS HomePageDescription,
        search_results_title        AS SearchResultsTitle,
        search_results_description  AS SearchResultsDescription,
        listing_details_title       AS ListingDetailsTitle,
        listing_details_description AS ListingDetailsDescription,
        agent_results_title         AS AgentResultsTitle,
        agent_results_description   AS AgentResultsDescription,
        agent_profile_title         AS AgentProfileTitle,
        agent_profile_description   AS AgentProfileDescription,
        office_results_title        AS OfficeResultsTitle,
        office_results_description  AS OfficeResultsDescription,
        office_profile_title        AS OfficeProfileTitle,
        office_profile_description  AS OfficeProfileDescription
        """;

    private const string AgentSeoColumns = """
        home_page_title             AS HomePageTitle,
        home_page_description       AS HomePageDescription,
        search_results_title        AS SearchResultsTitle,
        search_results_description  AS SearchResultsDescription,
        listing_details_title       AS ListingDetailsTitle,
        listing_details_description AS ListingDetailsDescription,
        agent_profile_title         AS AgentProfileTitle,
        agent_profile_description   AS AgentProfileDescription
        """;

    // ── Broker SEO ────────────────────────────────────────────────────────────────

    public async Task<BrokerSeoResponse> GetBrokerSeoAsync(Guid orgId)
    {
        using var conn = db.Create();

        var defaults = await conn.QueryFirstOrDefaultAsync<BrokerSeoDto>($"""
            SELECT {BrokerSeoColumns}
            FROM   website_studio.broker_seo_defaults
            LIMIT  1
            """) ?? new BrokerSeoDto();

        var custom = await conn.QueryFirstOrDefaultAsync<BrokerSeoDto>($"""
            SELECT {BrokerSeoColumns}
            FROM   website_studio.broker_seo_settings
            WHERE  org_id = @OrgId
            """, new { OrgId = orgId }) ?? new BrokerSeoDto();

        return new BrokerSeoResponse(defaults, custom);
    }

    public async Task SaveBrokerSeoAsync(Guid orgId, SaveBrokerSeoRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_seo_settings
                (org_id,
                 home_page_title, home_page_description,
                 search_results_title, search_results_description,
                 listing_details_title, listing_details_description,
                 agent_results_title, agent_results_description,
                 agent_profile_title, agent_profile_description,
                 office_results_title, office_results_description,
                 office_profile_title, office_profile_description)
            VALUES
                (@OrgId,
                 @HomePageTitle, @HomePageDescription,
                 @SearchResultsTitle, @SearchResultsDescription,
                 @ListingDetailsTitle, @ListingDetailsDescription,
                 @AgentResultsTitle, @AgentResultsDescription,
                 @AgentProfileTitle, @AgentProfileDescription,
                 @OfficeResultsTitle, @OfficeResultsDescription,
                 @OfficeProfileTitle, @OfficeProfileDescription)
            ON CONFLICT (org_id) DO UPDATE SET
                home_page_title              = EXCLUDED.home_page_title,
                home_page_description        = EXCLUDED.home_page_description,
                search_results_title         = EXCLUDED.search_results_title,
                search_results_description   = EXCLUDED.search_results_description,
                listing_details_title        = EXCLUDED.listing_details_title,
                listing_details_description  = EXCLUDED.listing_details_description,
                agent_results_title          = EXCLUDED.agent_results_title,
                agent_results_description    = EXCLUDED.agent_results_description,
                agent_profile_title          = EXCLUDED.agent_profile_title,
                agent_profile_description    = EXCLUDED.agent_profile_description,
                office_results_title         = EXCLUDED.office_results_title,
                office_results_description   = EXCLUDED.office_results_description,
                office_profile_title         = EXCLUDED.office_profile_title,
                office_profile_description   = EXCLUDED.office_profile_description
            """, new
        {
            OrgId = orgId,
            req.HomePageTitle,       req.HomePageDescription,
            req.SearchResultsTitle,  req.SearchResultsDescription,
            req.ListingDetailsTitle, req.ListingDetailsDescription,
            req.AgentResultsTitle,   req.AgentResultsDescription,
            req.AgentProfileTitle,   req.AgentProfileDescription,
            req.OfficeResultsTitle,  req.OfficeResultsDescription,
            req.OfficeProfileTitle,  req.OfficeProfileDescription
        });

        await WriteChangeLogAsync(conn, orgId, null, "seo_settings", "updated");
    }

    // ── Agent SEO ─────────────────────────────────────────────────────────────────

    public async Task<AgentSeoResponse> GetAgentSeoAsync(Guid appUserId)
    {
        using var conn = db.Create();

        var defaults = await conn.QueryFirstOrDefaultAsync<AgentSeoDto>($"""
            SELECT {AgentSeoColumns}
            FROM   website_studio.agent_seo_defaults
            LIMIT  1
            """) ?? new AgentSeoDto();

        var custom = await conn.QueryFirstOrDefaultAsync<AgentSeoDto>($"""
            SELECT {AgentSeoColumns}
            FROM   website_studio.agent_seo_settings
            WHERE  app_user_id = @AppUserId
            """, new { AppUserId = appUserId }) ?? new AgentSeoDto();

        return new AgentSeoResponse(defaults, custom);
    }

    public async Task SaveAgentSeoAsync(Guid appUserId, SaveAgentSeoRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.agent_seo_settings
                (app_user_id,
                 home_page_title, home_page_description,
                 search_results_title, search_results_description,
                 listing_details_title, listing_details_description,
                 agent_profile_title, agent_profile_description)
            VALUES
                (@AppUserId,
                 @HomePageTitle, @HomePageDescription,
                 @SearchResultsTitle, @SearchResultsDescription,
                 @ListingDetailsTitle, @ListingDetailsDescription,
                 @AgentProfileTitle, @AgentProfileDescription)
            ON CONFLICT (app_user_id) DO UPDATE SET
                home_page_title             = EXCLUDED.home_page_title,
                home_page_description       = EXCLUDED.home_page_description,
                search_results_title        = EXCLUDED.search_results_title,
                search_results_description  = EXCLUDED.search_results_description,
                listing_details_title       = EXCLUDED.listing_details_title,
                listing_details_description = EXCLUDED.listing_details_description,
                agent_profile_title         = EXCLUDED.agent_profile_title,
                agent_profile_description   = EXCLUDED.agent_profile_description
            """, new
        {
            AppUserId = appUserId,
            req.HomePageTitle,       req.HomePageDescription,
            req.SearchResultsTitle,  req.SearchResultsDescription,
            req.ListingDetailsTitle, req.ListingDetailsDescription,
            req.AgentProfileTitle,   req.AgentProfileDescription
        });

        await WriteChangeLogAsync(conn, null, appUserId, "seo_settings", "updated");
    }

    // ── Google ────────────────────────────────────────────────────────────────────
    // Google changes intentionally do NOT write to change_log (per schema design).

    public async Task<GoogleSettingsDto?> GetGoogleSettingsAsync(Guid orgId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<GoogleSettingsDto>("""
            SELECT analytics_tag_id AS AnalyticsTagId,
                   tag_manager_id   AS TagManagerId,
                   maps_api_key     AS MapsApiKey
            FROM   website_studio.google_settings
            WHERE  org_id = @OrgId
            """, new { OrgId = orgId });
    }

    public async Task SaveGoogleSettingsAsync(Guid orgId, SaveGoogleSettingsRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.google_settings
                (org_id, analytics_tag_id, tag_manager_id, maps_api_key)
            VALUES
                (@OrgId, @AnalyticsTagId, @TagManagerId, @MapsApiKey)
            ON CONFLICT (org_id) DO UPDATE SET
                analytics_tag_id = EXCLUDED.analytics_tag_id,
                tag_manager_id   = EXCLUDED.tag_manager_id,
                maps_api_key     = EXCLUDED.maps_api_key
            """, new
        {
            OrgId = orgId,
            req.AnalyticsTagId,
            req.TagManagerId,
            req.MapsApiKey
        });
    }

    // ── Helpers ───────────────────────────────────────────────────────────────────

    private static async Task WriteChangeLogAsync(
        System.Data.IDbConnection conn,
        Guid? orgId, Guid? appUserId,
        string section, string action)
    {
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log
                (org_id, app_user_id, section, action)
            VALUES
                (@OrgId, @AppUserId, @Section, @Action)
            """, new { OrgId = orgId, AppUserId = appUserId, Section = section, Action = action });
    }
}
