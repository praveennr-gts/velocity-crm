using Dapper;
using VelocityCRM.Core.AgentWebsite;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.AgentWebsite;

public class AgentWebsiteRepository(DbConnectionFactory pgDb) : IAgentWebsiteRepository
{
    // ── Config ────────────────────────────────────────────────────────────────

    // System-level template used as the default agent website payload.
    // Placeholders ({{domainName}}, {{idAgent}}, etc.) are resolved by the website renderer.
    // Stored here rather than in the DB because it never varies per tenant.
    private const string DefaultAgentPayload = """{"domainName":"{{domainName}}","UseSecure":true,"isAgentWebsite":true,"idAgent":"{{idAgent}}","collection":1,"styleData":{},"siteSettings":{"favicon":"","googleVerificationKey":"","PrimaryFont":"Open Sans","SecondaryFont":"Roboto","websiteColors":["#00004B","#404078","#7F7FA5","#F5F5FA"],"pageBackground":"#000","customSiteVariables":{"fallbackWebsiteIdForTranslationTokens":-1}},"metadata":{"pageType":"HomePage","title":"MAIN LOCATION Homes for Sale and Home Rentals | Company Name","description":"Company Name offers some of the finest and most unique MAIN LOCATION Homes for Sale. Explore our collection of MAIN LOCATION Real Estate to discover the dream home of your choice.","ogImage":""},"customPages":[],"otherPagesMeta":[{"pageType":"AgentProfilePage","title":"{#agentname#} Real Estate Agent","description":"{#agentname#} is a Professional Real Estate Agent in {#city#}. Let {#agentname#} help you discover your dream home."},{"pageType":"ListingDetailsPage","title":"{#address#}, [#{#neighborhood#}, #]{#city#}, {#stateabbr#} {#zip#} {#type#} for {#singular_channel#}","description":"Get details of {#originaladdress#} {#type#} for {#singular_channel#} in {#city#}, {#stateabbr#} {#zip#} and view its photos, videos, amenities and local information."},{"pageType":"SearchResultsPage","title":"Homes for Sale","description":"Search listings"}],"collection":1,"saved":true}""";

    public async Task<AgentWebsiteConfig?> GetConfigAsync(Guid appUserId, string idAgent)
    {
        using var conn = pgDb.Create();
        var websiteUrl = await conn.ExecuteScalarAsync<string?>("""
            SELECT website_url
            FROM   website_studio.agent_activations
            WHERE  app_user_id = @AppUserId
            LIMIT  1
            """, new { AppUserId = appUserId });

        return new AgentWebsiteConfig(
            DefaultPayLoad:  DefaultAgentPayload,
            AgentWebsiteUrl: websiteUrl,
            GTSAgentId:      idAgent.ToUpperInvariant());
    }

    // ── Activation ────────────────────────────────────────────────────────────

    public async Task<AgentActivationStatus?> GetActivationStatusAsync(Guid appUserId)
    {
        using var conn = pgDb.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentActivationStatus>("""
            SELECT is_active       AS "IsActive",
                   is_team         AS "IsTeam",
                   deactivated_at  AS "DateDeactivated"
            FROM   website_studio.agent_activations
            WHERE  app_user_id = @AppUserId
            ORDER  BY created_at DESC
            LIMIT  1
            """, new { AppUserId = appUserId });
    }

    public async Task ActivateAsync(Guid appUserId, Guid orgId)
    {
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.agent_activations (app_user_id, org_id, is_active)
            VALUES (@AppUserId, @OrgId, true)
            ON CONFLICT (app_user_id, org_id) DO UPDATE
                SET is_active      = true,
                    deactivated_at = NULL,
                    updated_at     = now()
            """, new { AppUserId = appUserId, OrgId = orgId });
    }

    public async Task DeactivateAsync(Guid appUserId)
    {
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.agent_activations
            SET    is_active      = false,
                   deactivated_at = now(),
                   updated_at     = now()
            WHERE  app_user_id = @AppUserId
            """, new { AppUserId = appUserId });
    }

    // ── Agent Carousel — resolve UUID from legacy int ─────────────────────────────────────

    private async Task<Guid> ResolveAppUserIdAsync(int idAppUser)
    {
        using var conn = pgDb.Create();
        return await conn.ExecuteScalarAsync<Guid>(
            "SELECT id FROM public.app_users WHERE id_app_user = @idAppUser",
            new { idAppUser });
    }

    private const string AgentCarouselSlideColumns = """
        id                                         AS "Id",
        listing_id                                 AS "IdListing",
        title                                      AS "Title",
        slide_type                                 AS "Type",
        image_url                                  AS "ImageUrl",
        click_through_url                          AS "ClickThroughLink",
        video_url                                  AS "VideoUrl",
        CASE WHEN is_active THEN 'Y' ELSE 'N' END  AS "Active",
        sort_order                                  AS "SortOrder",
        location                                   AS "Location"
        """;

    // ── Carousel Slides (PostgreSQL — agent scope) ────────────────────────────────────────

    public async Task<IEnumerable<CarouselSlide>> GetCarouselSlidesAsync(int idAppUser, string? type)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        return await conn.QueryAsync<CarouselSlide>($"""
            SELECT {AgentCarouselSlideColumns}
            FROM   website_studio.carousel_slides
            WHERE  website_type = 'agent'
              AND  app_user_id = @appUserId
              AND  (@type::text IS NULL OR slide_type = @type)
            ORDER  BY sort_order, id
            """, new { appUserId, type });
    }

    public async Task<CarouselSlide?> GetCarouselSlideByIdAsync(int idAppUser, Guid slideId)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        return await conn.QueryFirstOrDefaultAsync<CarouselSlide>($"""
            SELECT {AgentCarouselSlideColumns}
            FROM   website_studio.carousel_slides
            WHERE  website_type = 'agent'
              AND  app_user_id = @appUserId
              AND  id = @slideId
            """, new { appUserId, slideId });
    }

    public async Task<Guid> CreateCarouselSlideAsync(int idAppUser, SaveSlideRequest req)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        var id = await conn.ExecuteScalarAsync<Guid>("""
            INSERT INTO website_studio.carousel_slides
                (website_type, app_user_id, listing_id, title, slide_type,
                 image_url, click_through_url, video_url, location, is_active, sort_order)
            VALUES
                ('agent', @appUserId, @IdListing, @Title, @Type,
                 @ImageUrl, @ClickThroughLink, @VideoUrl, @Location, true,
                 COALESCE((SELECT MAX(sort_order)
                           FROM   website_studio.carousel_slides
                           WHERE  website_type = 'agent' AND app_user_id = @appUserId), 0) + 1)
            RETURNING id
            """, new
        {
            appUserId,
            req.IdListing, req.Title, req.Type,
            req.ImageUrl, req.ClickThroughLink, req.VideoUrl, req.Location
        });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, app_user_id, is_published)
            VALUES ('agent', @appUserId, false)
            """, new { appUserId });
        return id;
    }

    public async Task UpdateCarouselSlideAsync(int idAppUser, Guid slideId, SaveSlideRequest req)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.carousel_slides
            SET    listing_id        = @IdListing,
                   title             = @Title,
                   slide_type        = @Type,
                   image_url         = @ImageUrl,
                   click_through_url = @ClickThroughLink,
                   video_url         = @VideoUrl,
                   location          = @Location,
                   updated_at        = now()
            WHERE  website_type = 'agent'
              AND  app_user_id = @appUserId
              AND  id = @slideId
            """, new
        {
            appUserId, slideId,
            req.IdListing, req.Title, req.Type,
            req.ImageUrl, req.ClickThroughLink, req.VideoUrl, req.Location
        });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, app_user_id, is_published)
            VALUES ('agent', @appUserId, false)
            """, new { appUserId });
    }

    public async Task ActivateCarouselSlidesAsync(int idAppUser, string? type, bool active)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.carousel_slides
            SET    is_active  = @active,
                   updated_at = now()
            WHERE  website_type = 'agent'
              AND  app_user_id = @appUserId
              AND  (@type::text IS NULL OR slide_type = @type)
            """, new { appUserId, type, active });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, app_user_id, is_published)
            VALUES ('agent', @appUserId, false)
            """, new { appUserId });
    }

    public async Task DeleteCarouselSlideAsync(int idAppUser, Guid slideId)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            DELETE FROM website_studio.carousel_slides
            WHERE  website_type = 'agent'
              AND  app_user_id = @appUserId
              AND  id = @slideId
            """, new { appUserId, slideId });
        await conn.ExecuteAsync("""
            WITH ranked AS (
                SELECT id, ROW_NUMBER() OVER (ORDER BY sort_order, id) AS rn
                FROM   website_studio.carousel_slides
                WHERE  website_type = 'agent' AND app_user_id = @appUserId
            )
            UPDATE website_studio.carousel_slides cs
            SET    sort_order = r.rn,
                   updated_at = now()
            FROM   ranked r
            WHERE  cs.id = r.id
            """, new { appUserId });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, app_user_id, is_published)
            VALUES ('agent', @appUserId, false)
            """, new { appUserId });
    }

    public async Task ReorderCarouselSlidesAsync(int idAppUser, SlideOrderItem order)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.carousel_slides
            SET    sort_order = @Index,
                   updated_at = now()
            WHERE  website_type = 'agent'
              AND  app_user_id = @appUserId
              AND  id = @Id
            """, new { appUserId, order.Id, order.Index });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, app_user_id, is_published)
            VALUES ('agent', @appUserId, false)
            """, new { appUserId });
    }

    // ── Carousel Display Options (PostgreSQL — agent scope) ───────────────────────────────

    public async Task<CarouselDisplayOption?> GetCarouselDisplayOptionAsync(int idAppUser)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        return await conn.QueryFirstOrDefaultAsync<CarouselDisplayOption>("""
            SELECT active_media                AS "ActiveMedia",
                   show_listing_slides         AS "Listing",
                   show_neighborhood_slides    AS "Neighborhood",
                   show_custom_slides          AS "Custom",
                   auto_activate               AS "AutoActivate",
                   auto_update_listings        AS "AutoUpdateListings",
                   randomize_order             AS "UseMediaInRandomOrder"
            FROM   website_studio.carousel_display_options
            WHERE  website_type = 'agent'
              AND  app_user_id = @appUserId
            """, new { appUserId });
    }

    public async Task SaveCarouselDisplayOptionAsync(int idAppUser, CarouselDisplayOption opt)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.carousel_display_options
                (website_type, app_user_id, active_media, show_listing_slides, show_neighborhood_slides,
                 show_custom_slides, auto_activate, auto_update_listings, randomize_order)
            VALUES
                ('agent', @appUserId, @ActiveMedia, @Listing, @Neighborhood,
                 @Custom, @AutoActivate, @AutoUpdateListings, @UseMediaInRandomOrder)
            ON CONFLICT (app_user_id) DO UPDATE
            SET active_media             = EXCLUDED.active_media,
                show_listing_slides      = EXCLUDED.show_listing_slides,
                show_neighborhood_slides = EXCLUDED.show_neighborhood_slides,
                show_custom_slides       = EXCLUDED.show_custom_slides,
                auto_activate            = EXCLUDED.auto_activate,
                auto_update_listings     = EXCLUDED.auto_update_listings,
                randomize_order          = EXCLUDED.randomize_order,
                updated_at               = now()
            """, new
        {
            appUserId,
            opt.ActiveMedia, opt.Listing, opt.Neighborhood, opt.Custom,
            opt.AutoActivate, opt.AutoUpdateListings, opt.UseMediaInRandomOrder
        });
    }

    // ── Carousel Settings (PostgreSQL — agent scope) ──────────────────────────────────────

    public async Task<CarouselSettings?> GetCarouselSettingsAsync(int idAppUser)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        return await conn.QueryFirstOrDefaultAsync<CarouselSettings>("""
            SELECT feed_listing_ids::text  AS "FeedListingIds",
                   has_new_listings        AS "HasNewListingsBeenAdded"
            FROM   website_studio.carousel_settings
            WHERE  website_type = 'agent'
              AND  app_user_id = @appUserId
            """, new { appUserId });
    }

    public async Task SetAutoActivateAsync(int idAppUser, bool autoActivate)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.carousel_display_options (website_type, app_user_id, auto_activate)
            VALUES ('agent', @appUserId, @autoActivate)
            ON CONFLICT (app_user_id) DO UPDATE
            SET auto_activate = @autoActivate,
                updated_at    = now()
            """, new { appUserId, autoActivate });
    }

    public async Task SetHasNewListingsBeenAddedAsync(int idAppUser, bool hasNew)
    {
        var appUserId = await ResolveAppUserIdAsync(idAppUser);
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.carousel_settings (website_type, app_user_id, has_new_listings)
            VALUES ('agent', @appUserId, @hasNew)
            ON CONFLICT (app_user_id) DO UPDATE
            SET has_new_listings = @hasNew,
                updated_at       = now()
            """, new { appUserId, hasNew });
    }
}
