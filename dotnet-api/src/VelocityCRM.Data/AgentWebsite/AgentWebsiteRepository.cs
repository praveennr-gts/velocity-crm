using Dapper;
using VelocityCRM.Core.AgentWebsite;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.AgentWebsite;

public class AgentWebsiteRepository(LegacyDbConnectionFactory db, DbConnectionFactory pgDb) : IAgentWebsiteRepository
{
    // ── Config ────────────────────────────────────────────────────────────────

    public async Task<AgentWebsiteConfig?> GetConfigAsync(int idAppUser, string idAgent)
    {
        using var conn = db.Create();

        var url = await conn.QueryFirstOrDefaultAsync<string?>(
            "SELECT AgentWebsiteUrl FROM AppUser WHERE IdAppUser = @idAppUser",
            new { idAppUser });

        var gts = await conn.QueryFirstOrDefaultAsync<string?>(
            "SELECT GTSAgentId FROM Configuration_AgentWebsites WHERE IdAgent = @idAgent",
            new { idAgent });

        var payload = await conn.QueryFirstOrDefaultAsync<string?>(
            "SELECT TOP 1 DefaultPayLoad FROM BrokerWebsite_AgentWebsiteDefaultDefaultPayLoad");

        return new AgentWebsiteConfig(payload, url, gts);
    }

    // ── Activation ────────────────────────────────────────────────────────────

    public async Task<AgentActivationStatus?> GetActivationStatusAsync(string idAgent)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentActivationStatus>("""
            SELECT TOP 1
                CAST(ISNULL(Status, 0) AS bit)        AS IsActive,
                CAST(ISNULL(IsTeam, 0)  AS bit)        AS IsTeam,
                DateDeactivated
            FROM BrokerWebsite_AgentWebsiteCreatedLog
            WHERE IdAgent = @idAgent
            ORDER BY DateCreated DESC
            """, new { idAgent });
    }

    public async Task ActivateAsync(int idAppUser, string idAgent, int idWebsite)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (
                SELECT 1 FROM BrokerWebsite_AgentWebsiteCreatedLog
                WHERE IdAgent = @idAgent AND IdWebsite = @idWebsite)
            BEGIN
                UPDATE BrokerWebsite_AgentWebsiteCreatedLog
                SET    Status          = 1,
                       DateDeactivated = NULL,
                       ProcessStatus   = 0
                WHERE  IdAgent = @idAgent AND IdWebsite = @idWebsite
            END
            ELSE
            BEGIN
                INSERT INTO BrokerWebsite_AgentWebsiteCreatedLog
                    (IdWebsite, IdAgent, DateCreated, ProcessStatus, Status)
                VALUES
                    (@idWebsite, @idAgent, GETDATE(), 0, 1)
            END
            """, new { idAppUser, idAgent, idWebsite });
    }

    public async Task DeactivateAsync(string idAgent)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_AgentWebsiteCreatedLog
            SET    Status          = 0,
                   DateDeactivated = GETDATE()
            WHERE  IdAgent = @idAgent
            """, new { idAgent });
    }

    // ── Homepage templates ────────────────────────────────────────────────────

    public async Task<IEnumerable<AgentHomepageTemplate>> GetTemplatesAsync(int idAppUser)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<AgentHomepageTemplate>("""
            SELECT TemplateId, IdCategory, Title,
                   PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                   PrimaryFont, SecondaryFont, UserTheme, IsCurrentTemplate,
                   PreviewImage, Sections, IsDeleted,
                   DateCreated, DateUpdated, DateActivated
            FROM   AgentWebsite_HomePageTemplates
            WHERE  IdAppUser = @idAppUser AND (IsDeleted = 0 OR IsDeleted IS NULL)
            ORDER  BY DateCreated DESC
            """, new { idAppUser });
    }

    public async Task<AgentHomepageTemplate?> GetTemplateByIdAsync(int idAppUser, int templateId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentHomepageTemplate>("""
            SELECT TemplateId, IdCategory, Title,
                   PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                   PrimaryFont, SecondaryFont, UserTheme, IsCurrentTemplate,
                   PreviewImage, Sections, IsDeleted,
                   DateCreated, DateUpdated, DateActivated
            FROM   AgentWebsite_HomePageTemplates
            WHERE  IdAppUser = @idAppUser AND TemplateId = @templateId
              AND  (IsDeleted = 0 OR IsDeleted IS NULL)
            """, new { idAppUser, templateId });
    }

    public async Task<AgentHomepageTemplate?> GetActiveTemplateAsync(int idAppUser)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentHomepageTemplate>("""
            SELECT TOP 1
                   TemplateId, IdCategory, Title,
                   PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                   PrimaryFont, SecondaryFont, UserTheme, IsCurrentTemplate,
                   PreviewImage, Sections, IsDeleted,
                   DateCreated, DateUpdated, DateActivated
            FROM   AgentWebsite_HomePageTemplates
            WHERE  IdAppUser = @idAppUser
              AND  IsCurrentTemplate = 1
              AND  (IsDeleted = 0 OR IsDeleted IS NULL)
            """, new { idAppUser });
    }

    public async Task<int> SaveTemplateAsync(int idAppUser, SaveAgentTemplateRequest req, int? templateId = null)
    {
        using var conn = db.Create();

        if (templateId.HasValue)
        {
            await conn.ExecuteAsync("""
                UPDATE AgentWebsite_HomePageTemplates
                SET    IdCategory     = @IdCategory,
                       Title          = @Title,
                       PrimaryColor   = @PrimaryColor,
                       SecondaryColor = @SecondaryColor,
                       TertiaryColor  = @TertiaryColor,
                       AccentColor    = @AccentColor,
                       PrimaryFont    = @PrimaryFont,
                       SecondaryFont  = @SecondaryFont,
                       UserTheme      = @UserTheme,
                       PreviewImage   = @PreviewImage,
                       Sections       = @Sections,
                       DateUpdated    = GETDATE()
                WHERE  IdAppUser = @idAppUser AND TemplateId = @templateId
                  AND  (IsDeleted = 0 OR IsDeleted IS NULL)
                """, new
            {
                idAppUser, templateId,
                req.IdCategory, req.Title,
                req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
                req.PrimaryFont, req.SecondaryFont,
                req.UserTheme, req.PreviewImage, req.Sections
            });
            return templateId.Value;
        }

        return await conn.ExecuteScalarAsync<int>("""
            INSERT INTO AgentWebsite_HomePageTemplates
                (IdCategory, Title, PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                 PrimaryFont, SecondaryFont, UserTheme, PreviewImage, Sections,
                 IdAppUser, IsCurrentTemplate, IsDeleted, DateCreated, DateUpdated)
            OUTPUT INSERTED.TemplateId
            VALUES
                (@IdCategory, @Title, @PrimaryColor, @SecondaryColor, @TertiaryColor, @AccentColor,
                 @PrimaryFont, @SecondaryFont, @UserTheme, @PreviewImage, @Sections,
                 @idAppUser, 0, 0, GETDATE(), GETDATE())
            """, new
        {
            idAppUser,
            req.IdCategory, req.Title,
            req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
            req.PrimaryFont, req.SecondaryFont,
            req.UserTheme, req.PreviewImage, req.Sections
        });
    }

    public async Task ActivateTemplateAsync(int idAppUser, int templateId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE AgentWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 0,
                   DateUpdated       = GETDATE()
            WHERE  IdAppUser = @idAppUser;

            UPDATE AgentWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 1,
                   DateActivated     = GETDATE(),
                   DateUpdated       = GETDATE()
            WHERE  IdAppUser = @idAppUser AND TemplateId = @templateId;
            """, new { idAppUser, templateId });
    }

    public async Task DeleteTemplateAsync(int idAppUser, int templateId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE AgentWebsite_HomePageTemplates
            SET    IsDeleted   = 1,
                   DateUpdated = GETDATE()
            WHERE  IdAppUser = @idAppUser AND TemplateId = @templateId
            """, new { idAppUser, templateId });
    }

    // ── Publish ───────────────────────────────────────────────────────────────

    public async Task<AgentPublishStatus> GetPublishStatusAsync(int idAppUser)
    {
        using var conn = db.Create();

        var row = await conn.QueryFirstOrDefaultAsync<(bool IsActivated, DateTime? LastPublishDate)>("""
            SELECT
                CAST(CASE WHEN ac.IdAgent IS NOT NULL THEN 1 ELSE 0 END AS bit) AS IsActivated,
                au.AgentWebsiteLastPublishedDate AS LastPublishDate
            FROM AppUser au
            LEFT JOIN AppUser_Contexts ctx
                ON ctx.IdAppUser = au.IdAppUser AND ctx.IsDefault = 1
            LEFT JOIN BrokerWebsite_AgentWebsiteCreatedLog ac
                ON ac.IdAgent = ctx.IdAgent AND ac.Status = 1
            WHERE au.IdAppUser = @idAppUser
            """, new { idAppUser });

        return new AgentPublishStatus(
            SaveEnabled:    true,
            PublishEnabled: row.IsActivated,
            LastPublishDate: row.LastPublishDate);
    }

    public async Task RecordPublishAsync(int idAppUser, string idAgent)
    {
        using var conn = db.Create();

        // Look up account context for the publish log
        var ctx = await conn.QueryFirstOrDefaultAsync<(int IdWebsite, int IdAccount, int IdAccountGroup)>("""
            SELECT TOP 1
                ISNULL(bw.IdWebsite, 0) AS IdWebsite,
                c.IdAccount,
                c.IdAccountGroup
            FROM AppUser_Contexts c
            LEFT JOIN BrokerWebsite_AgentWebsiteCreatedLog bw
                ON bw.IdAgent = c.IdAgent
            WHERE c.IdAppUser = @idAppUser AND c.IsDefault = 1
            """, new { idAppUser });

        await conn.ExecuteAsync("""
            INSERT INTO AgentWebsite_Published_Log
                (IdWebsite, IdAccount, IdAccountGroup, IdAgent, PublishedDate, IdAppUSer, IsSynced)
            VALUES
                (@idWebsite, @idAccount, @idAccountGroup, @idAgent, GETDATE(), @idAppUser, 0);

            UPDATE AppUser
            SET    AgentWebsiteLastPublishedDate = GETDATE()
            WHERE  IdAppUser = @idAppUser;
            """, new
        {
            idWebsite      = ctx.IdWebsite,
            idAccount      = ctx.IdAccount,
            idAccountGroup = ctx.IdAccountGroup,
            idAgent,
            idAppUser
        });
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
