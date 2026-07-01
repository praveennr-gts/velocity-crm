using Dapper;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.WebsiteStudio;

public class WebsiteStudioRepository(LegacyDbConnectionFactory db, DbConnectionFactory pgDb) : IWebsiteStudioRepository
{
    // ── Homepage Templates ─────────────────────────────────────────────

    public async Task<IEnumerable<HomepageTemplate>> GetHomepageTemplatesAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<HomepageTemplate>("""
            SELECT TemplateId, IdCategory, Title, PrimaryColor, SecondaryColor,
                   TertiaryColor, AccentColor, PrimaryFont, SecondaryFont,
                   UserTheme, IsCurrentTemplate, PreviewImage, Sections,
                   IdWebsite, IsDeleted, DateCreated, DateUpdated, DateActivated
            FROM   BrokerWebsite_HomePageTemplates
            WHERE  (IdWebsite = 0 OR IdWebsite = @idWebsite)
              AND  IsDeleted = 0
            ORDER  BY DateCreated DESC
            """, new { idWebsite });
    }

    public async Task<HomepageTemplate?> GetHomepageTemplateByIdAsync(int idWebsite, int templateId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<HomepageTemplate>("""
            SELECT TemplateId, IdCategory, Title, PrimaryColor, SecondaryColor,
                   TertiaryColor, AccentColor, PrimaryFont, SecondaryFont,
                   UserTheme, IsCurrentTemplate, PreviewImage, Sections,
                   IdWebsite, IsDeleted, DateCreated, DateUpdated, DateActivated
            FROM   BrokerWebsite_HomePageTemplates
            WHERE  (IdWebsite = 0 OR IdWebsite = @idWebsite)
              AND  TemplateId = @templateId
              AND  IsDeleted = 0
            """, new { idWebsite, templateId });
    }

    public async Task<int> SaveHomepageTemplateAsync(int idWebsite, SaveHomepageTemplateRequest req, int? templateId = null)
    {
        using var conn = db.Create();

        if (templateId.HasValue)
        {
            // Only update if the template is owned by this org (IdWebsite <> 0 guard matches legacy SP).
            // If templateId points to a global template (IdWebsite = 0) the UPDATE hits 0 rows → fall through to INSERT.
            var updated = await conn.ExecuteAsync("""
                UPDATE BrokerWebsite_HomePageTemplates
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
                WHERE  TemplateId = @templateId
                  AND  IdWebsite <> 0
                  AND  IdWebsite = @idWebsite
                  AND  IsDeleted = 0
                """, new
            {
                idWebsite, templateId,
                req.IdCategory, req.Title,
                req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
                req.PrimaryFont, req.SecondaryFont,
                req.UserTheme, req.PreviewImage, req.Sections
            });
            if (updated > 0) return templateId.Value;
        }

        // INSERT: new template, or org copy of a global (IdWebsite=0) template
        return await conn.ExecuteScalarAsync<int>("""
            INSERT INTO BrokerWebsite_HomePageTemplates
                (IdCategory, Title, PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                 PrimaryFont, SecondaryFont, UserTheme, PreviewImage, Sections,
                 IdWebsite, IsCurrentTemplate, IsDeleted, DateCreated, DateUpdated)
            OUTPUT INSERTED.TemplateId
            VALUES
                (@IdCategory, @Title, @PrimaryColor, @SecondaryColor, @TertiaryColor, @AccentColor,
                 @PrimaryFont, @SecondaryFont, 1, @PreviewImage, @Sections,
                 @idWebsite, 0, 0, GETDATE(), GETDATE())
            """, new
        {
            idWebsite,
            req.IdCategory, req.Title,
            req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
            req.PrimaryFont, req.SecondaryFont,
            req.PreviewImage, req.Sections
        });
    }

    public async Task ActivateHomepageTemplateAsync(int idWebsite, int templateId)
    {
        using var conn = db.Create();
        // Mark the specific template active regardless of its IdWebsite (matches legacy SP: global
        // templates can be activated and carry IsCurrentTemplate = 1 on the global row).
        // Then clear all other templates that belong to this org.
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 1, DateActivated = GETDATE(), DateUpdated = GETDATE()
            WHERE  TemplateId = @templateId

            UPDATE BrokerWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 0, DateActivated = NULL
            WHERE  IdWebsite = @idWebsite AND TemplateId <> @templateId
            """, new { idWebsite, templateId });
    }

    public async Task DeleteHomepageTemplateAsync(int idWebsite, int templateId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_HomePageTemplates
            SET    IsDeleted = 1, DateUpdated = GETDATE()
            WHERE  IdWebsite = @idWebsite AND TemplateId = @templateId
            """, new { idWebsite, templateId });
    }

    // ── Style Management ───────────────────────────────────────────────

    public async Task<StyleManagement?> GetStyleManagementAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<StyleManagement>("""
            SELECT IdWebsite, ColorSet, Fonts,
                   PrimaryColor, SecondaryColor, BackgroundAccent,
                   SectionTitle, HeaderText, HeaderBackground
            FROM   BrokerWebsite_StyleManagement
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SaveStyleManagementAsync(int idWebsite, StyleManagement style)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_StyleManagement WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_StyleManagement
                SET    ColorSet         = @ColorSet,
                       Fonts            = @Fonts,
                       PrimaryColor     = @PrimaryColor,
                       SecondaryColor   = @SecondaryColor,
                       BackgroundAccent = @BackgroundAccent,
                       SectionTitle     = @SectionTitle,
                       HeaderText       = @HeaderText,
                       HeaderBackground = @HeaderBackground
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_StyleManagement
                    (IdWebsite, ColorSet, Fonts, PrimaryColor, SecondaryColor,
                     BackgroundAccent, SectionTitle, HeaderText, HeaderBackground)
                VALUES
                    (@idWebsite, @ColorSet, @Fonts, @PrimaryColor, @SecondaryColor,
                     @BackgroundAccent, @SectionTitle, @HeaderText, @HeaderBackground)
            """, new
        {
            idWebsite,
            style.ColorSet, style.Fonts,
            style.PrimaryColor, style.SecondaryColor, style.BackgroundAccent,
            style.SectionTitle, style.HeaderText, style.HeaderBackground
        });
    }

    // ── Fonts ──────────────────────────────────────────────────────────────

    public async Task<IEnumerable<WebsiteFont>> GetFontsAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<WebsiteFont>("""
            SELECT Name, URL AS Url, Type
            FROM   Configuration_BrokerWebsite_Fonts
            WHERE  IdWebsite = 0 OR IdWebsite = @idWebsite
            ORDER  BY Name, Type
            """, new { idWebsite });
    }

    // ── SEO ───────────────────────────────────────────────────────────────────────

    public async Task<SeoSettingsResponse> GetSeoAsync(int idWebsite)
    {
        using var conn = db.Create();
        const string sql = """
            SELECT HomePagePMT              AS HomePagePageMetaTitle,
                   HomePagePMD              AS HomePagePageMetaDescription,
                   SearchResultsPagePMT     AS SearchResultsPagePageMetaTitle,
                   SearchResultsPagePMD     AS SearchResultsPagePageMetaDescription,
                   ListingDetailsPagePMT    AS ListingDetailsPagePageMetaTitle,
                   ListingDetailsPagePMD    AS ListingDetailsPagePageMetaDescription,
                   AgentResultsPagePMT      AS AgentResultsPagePageMetaTitle,
                   AgentResultsPagePMD      AS AgentResultsPagePageMetaDescription,
                   AgentProfilePagePMT      AS AgentProfilePagePageMetaTitle,
                   AgentProfilePagePMD      AS AgentProfilePagePageMetaDescription,
                   OfficeResultsPagePMT     AS OfficeResultsPagePageMetaTitle,
                   OfficeResultsPagePMD     AS OfficeResultsPagePageMetaDescription,
                   OfficeProfilePagePMT     AS OfficeProfilePagePageMetaTitle,
                   OfficeProfilePagePMD     AS OfficeProfilePagePageMetaDescription
            FROM   {0}
            WHERE  IdWebsite = @idWebsite
            """;

        var defaultSeo = await conn.QueryFirstOrDefaultAsync<SeoSettings>(
            string.Format(sql, "BrokerWebsite_Settings_DefaultSEO"), new { idWebsite })
            ?? new SeoSettings();

        var customSeo = await conn.QueryFirstOrDefaultAsync<SeoSettings>(
            string.Format(sql, "BrokerWebsite_SettingsSEO"), new { idWebsite })
            ?? new SeoSettings();

        return new SeoSettingsResponse(defaultSeo, customSeo);
    }

    public async Task SaveSeoAsync(int idWebsite, SeoSettings seo)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_SettingsSEO WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_SettingsSEO
                SET    HomePagePMT              = @HomePagePageMetaTitle,
                       HomePagePMD              = @HomePagePageMetaDescription,
                       SearchResultsPagePMT     = @SearchResultsPagePageMetaTitle,
                       SearchResultsPagePMD     = @SearchResultsPagePageMetaDescription,
                       ListingDetailsPagePMT    = @ListingDetailsPagePageMetaTitle,
                       ListingDetailsPagePMD    = @ListingDetailsPagePageMetaDescription,
                       AgentResultsPagePMT      = @AgentResultsPagePageMetaTitle,
                       AgentResultsPagePMD      = @AgentResultsPagePageMetaDescription,
                       AgentProfilePagePMT      = @AgentProfilePagePageMetaTitle,
                       AgentProfilePagePMD      = @AgentProfilePagePageMetaDescription,
                       OfficeResultsPagePMT     = @OfficeResultsPagePageMetaTitle,
                       OfficeResultsPagePMD     = @OfficeResultsPagePageMetaDescription,
                       OfficeProfilePagePMT     = @OfficeProfilePagePageMetaTitle,
                       OfficeProfilePagePMD     = @OfficeProfilePagePageMetaDescription
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_SettingsSEO
                    (IdWebsite,
                     HomePagePMT, HomePagePMD,
                     SearchResultsPagePMT, SearchResultsPagePMD,
                     ListingDetailsPagePMT, ListingDetailsPagePMD,
                     AgentResultsPagePMT, AgentResultsPagePMD,
                     AgentProfilePagePMT, AgentProfilePagePMD,
                     OfficeResultsPagePMT, OfficeResultsPagePMD,
                     OfficeProfilePagePMT, OfficeProfilePagePMD)
                VALUES
                    (@idWebsite,
                     @HomePagePageMetaTitle, @HomePagePageMetaDescription,
                     @SearchResultsPagePageMetaTitle, @SearchResultsPagePageMetaDescription,
                     @ListingDetailsPagePageMetaTitle, @ListingDetailsPagePageMetaDescription,
                     @AgentResultsPagePageMetaTitle, @AgentResultsPagePageMetaDescription,
                     @AgentProfilePagePageMetaTitle, @AgentProfilePagePageMetaDescription,
                     @OfficeResultsPagePageMetaTitle, @OfficeResultsPagePageMetaDescription,
                     @OfficeProfilePagePageMetaTitle, @OfficeProfilePagePageMetaDescription)
            """, new
        {
            idWebsite,
            seo.HomePagePageMetaTitle,            seo.HomePagePageMetaDescription,
            seo.SearchResultsPagePageMetaTitle,   seo.SearchResultsPagePageMetaDescription,
            seo.ListingDetailsPagePageMetaTitle,  seo.ListingDetailsPagePageMetaDescription,
            seo.AgentResultsPagePageMetaTitle,    seo.AgentResultsPagePageMetaDescription,
            seo.AgentProfilePagePageMetaTitle,    seo.AgentProfilePagePageMetaDescription,
            seo.OfficeResultsPagePageMetaTitle,   seo.OfficeResultsPagePageMetaDescription,
            seo.OfficeProfilePagePageMetaTitle,   seo.OfficeProfilePagePageMetaDescription
        });
    }

    // ── Google ───────────────────────────────────────────────────────────────────

    public async Task<GoogleSettings?> GetGoogleAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<GoogleSettings>("""
            SELECT GoogleAnalyticsTagId, GoogleTagManagerId, GoogleMapsAPIKey
            FROM   BrokerWebsite_SettingsGoogle
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SaveGoogleAsync(int idWebsite, GoogleSettings google)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_SettingsGoogle WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_SettingsGoogle
                SET    GoogleAnalyticsTagId = @GoogleAnalyticsTagId,
                       GoogleTagManagerId   = @GoogleTagManagerId,
                       GoogleMapsAPIKey     = @GoogleMapsAPIKey
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_SettingsGoogle
                    (IdWebsite, GoogleAnalyticsTagId, GoogleTagManagerId, GoogleMapsAPIKey)
                VALUES
                    (@idWebsite, @GoogleAnalyticsTagId, @GoogleTagManagerId, @GoogleMapsAPIKey)
            """, new
        {
            idWebsite,
            google.GoogleAnalyticsTagId,
            google.GoogleTagManagerId,
            google.GoogleMapsAPIKey
        });
    }

    // ── Domain + SSL ──────────────────────────────────────────────────────────────

    public async Task<DomainSettings?> GetDomainAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<DomainSettings>("""
            SELECT d.DomainName, d.IsOwnDomain, d.IsSslEnabled, d.IsSslAdded,
                   (SELECT TOP 1 WebsiteUrl FROM Configuration_Website_Domains
                    WHERE IdWebsite = d.IdWebsite) AS PreLaunchSite
            FROM   BrokerWebsite_Domain d
            WHERE  d.IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SaveDomainAsync(int idWebsite, DomainSettings domain)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_Domain WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_Domain
                SET    DomainName   = @DomainName,
                       IsOwnDomain  = @IsOwnDomain
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_Domain (IdWebsite, DomainName, IsOwnDomain)
                VALUES (@idWebsite, @DomainName, @IsOwnDomain)
            """, new { idWebsite, domain.DomainName, domain.IsOwnDomain });
    }

    public async Task<SslTicketStatus?> GetSslTicketStatusAsync(string domainName)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<SslTicketStatus>("""
            SELECT TOP 1 DomainName, ProcessStatus, RetryStatus, DateCreated, DateCompleted
            FROM   SSL_Certificate_Request
            WHERE  DomainName = @domainName
            ORDER  BY DateCreated DESC
            """, new { domainName });
    }

    public async Task SetSslCertificateAsync(int idWebsite, bool isSslAdded, bool isSslEnabled)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_Domain WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_Domain
                SET    IsSslAdded   = @isSslAdded,
                       IsSslEnabled = @isSslEnabled
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_Domain (IdWebsite, IsSslAdded, IsSslEnabled)
                VALUES (@idWebsite, @isSslAdded, @isSslEnabled)
            """, new { idWebsite, isSslAdded, isSslEnabled });
    }

    // ── Color Collections + Header Styles ────────────────────────────────────────────

    public async Task<IEnumerable<ColorCollection>> GetColorCollectionsAsync()
    {
        using var conn = db.Create();
        return await conn.QueryAsync<ColorCollection>("""
            SELECT IdColorCollection, Name
            FROM   BrokerWebsite_StyleManagement_ColorCollection
            WHERE  IdWebsite = 0 OR IdWebsite IS NULL
            ORDER  BY IdColorCollection
            """);
    }

    public async Task<IEnumerable<HeaderStyle>> GetHeaderStylesAsync()
    {
        using var conn = db.Create();
        return await conn.QueryAsync<HeaderStyle>("""
            SELECT IdHeaderStyle, Name
            FROM   BrokerWebsite_StyleManagement_HeaderStyle
            ORDER  BY IdHeaderStyle
            """);
    }

    public async Task<IEnumerable<PresetColor>> GetPresetColorsAsync()
    {
        using var conn = db.Create();
        return await conn.QueryAsync<PresetColor>("""
            SELECT IdColorCollection, IdHeaderStyle, PresetColorsSet, TopPick
            FROM   BrokerWebsite_StyleManagement_PresetColors
            ORDER  BY IdColorCollection, IdHeaderStyle
            """);
    }

    // ── Carousel Slides (PostgreSQL) ──────────────────────────────────────────────────────

    private const string CarouselSlideColumns = """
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

    public async Task<IEnumerable<CarouselSlide>> GetCarouselSlidesAsync(Guid orgId, string? type)
    {
        using var conn = pgDb.Create();
        return await conn.QueryAsync<CarouselSlide>($"""
            SELECT {CarouselSlideColumns}
            FROM   website_studio.carousel_slides
            WHERE  website_type = 'broker'
              AND  org_id = @orgId
              AND  (@type::text IS NULL OR slide_type = @type)
            ORDER  BY sort_order, id
            """, new { orgId, type });
    }

    public async Task<CarouselSlide?> GetCarouselSlideByIdAsync(Guid orgId, Guid slideId)
    {
        using var conn = pgDb.Create();
        return await conn.QueryFirstOrDefaultAsync<CarouselSlide>($"""
            SELECT {CarouselSlideColumns}
            FROM   website_studio.carousel_slides
            WHERE  website_type = 'broker'
              AND  org_id = @orgId
              AND  id = @slideId
            """, new { orgId, slideId });
    }

    public async Task<Guid> CreateCarouselSlideAsync(Guid orgId, SaveSlideRequest req)
    {
        using var conn = pgDb.Create();
        var id = await conn.ExecuteScalarAsync<Guid>("""
            INSERT INTO website_studio.carousel_slides
                (website_type, org_id, listing_id, title, slide_type,
                 image_url, click_through_url, video_url, location, is_active, sort_order)
            VALUES
                ('broker', @orgId, @IdListing, @Title, @Type,
                 @ImageUrl, @ClickThroughLink, @VideoUrl, @Location, true,
                 COALESCE((SELECT MAX(sort_order)
                           FROM   website_studio.carousel_slides
                           WHERE  website_type = 'broker' AND org_id = @orgId), 0) + 1)
            RETURNING id
            """, new
        {
            orgId,
            req.IdListing, req.Title, req.Type,
            req.ImageUrl, req.ClickThroughLink, req.VideoUrl, req.Location
        });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, is_published)
            VALUES ('broker', @orgId, false)
            """, new { orgId });
        return id;
    }

    public async Task UpdateCarouselSlideAsync(Guid orgId, Guid slideId, SaveSlideRequest req)
    {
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
            WHERE  website_type = 'broker'
              AND  org_id = @orgId
              AND  id = @slideId
            """, new
        {
            orgId, slideId,
            req.IdListing, req.Title, req.Type,
            req.ImageUrl, req.ClickThroughLink, req.VideoUrl, req.Location
        });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, is_published)
            VALUES ('broker', @orgId, false)
            """, new { orgId });
    }

    public async Task ActivateCarouselSlidesAsync(Guid orgId, string? type, bool active)
    {
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.carousel_slides
            SET    is_active  = @active,
                   updated_at = now()
            WHERE  website_type = 'broker'
              AND  org_id = @orgId
              AND  (@type::text IS NULL OR slide_type = @type)
            """, new { orgId, type, active });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, is_published)
            VALUES ('broker', @orgId, false)
            """, new { orgId });
    }

    public async Task DeleteCarouselSlideAsync(Guid orgId, Guid slideId)
    {
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            DELETE FROM website_studio.carousel_slides
            WHERE  website_type = 'broker'
              AND  org_id = @orgId
              AND  id = @slideId
            """, new { orgId, slideId });
        await conn.ExecuteAsync("""
            WITH ranked AS (
                SELECT id, ROW_NUMBER() OVER (ORDER BY sort_order, id) AS rn
                FROM   website_studio.carousel_slides
                WHERE  website_type = 'broker' AND org_id = @orgId
            )
            UPDATE website_studio.carousel_slides cs
            SET    sort_order = r.rn,
                   updated_at = now()
            FROM   ranked r
            WHERE  cs.id = r.id
            """, new { orgId });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, is_published)
            VALUES ('broker', @orgId, false)
            """, new { orgId });
    }

    public async Task ReorderCarouselSlidesAsync(Guid orgId, SlideOrderItem order)
    {
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.carousel_slides
            SET    sort_order = @Index,
                   updated_at = now()
            WHERE  website_type = 'broker'
              AND  org_id = @orgId
              AND  id = @Id
            """, new { orgId, order.Id, order.Index });
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, is_published)
            VALUES ('broker', @orgId, false)
            """, new { orgId });
    }

    // ── Carousel Display Options (PostgreSQL) ─────────────────────────────────────────────

    public async Task<CarouselDisplayOption?> GetCarouselDisplayOptionAsync(Guid orgId)
    {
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
            WHERE  website_type = 'broker'
              AND  org_id = @orgId
            """, new { orgId });
    }

    public async Task SaveCarouselDisplayOptionAsync(Guid orgId, CarouselDisplayOption opt)
    {
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.carousel_display_options
                (website_type, org_id, active_media, show_listing_slides, show_neighborhood_slides,
                 show_custom_slides, auto_activate, auto_update_listings, randomize_order)
            VALUES
                ('broker', @orgId, @ActiveMedia, @Listing, @Neighborhood,
                 @Custom, @AutoActivate, @AutoUpdateListings, @UseMediaInRandomOrder)
            ON CONFLICT (org_id) DO UPDATE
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
            orgId,
            opt.ActiveMedia, opt.Listing, opt.Neighborhood, opt.Custom,
            opt.AutoActivate, opt.AutoUpdateListings, opt.UseMediaInRandomOrder
        });
    }

    // ── Carousel Settings (PostgreSQL) ────────────────────────────────────────────────────

    public async Task<CarouselSettings?> GetCarouselSettingsAsync(Guid orgId)
    {
        using var conn = pgDb.Create();
        return await conn.QueryFirstOrDefaultAsync<CarouselSettings>("""
            SELECT feed_listing_ids::text  AS "FeedListingIds",
                   has_new_listings        AS "HasNewListingsBeenAdded"
            FROM   website_studio.carousel_settings
            WHERE  website_type = 'broker'
              AND  org_id = @orgId
            """, new { orgId });
    }

    public async Task SetAutoActivateAsync(Guid orgId, bool autoActivate)
    {
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.carousel_display_options (website_type, org_id, auto_activate)
            VALUES ('broker', @orgId, @autoActivate)
            ON CONFLICT (org_id) DO UPDATE
            SET auto_activate = @autoActivate,
                updated_at    = now()
            """, new { orgId, autoActivate });
    }

    public async Task SetHasNewListingsBeenAddedAsync(Guid orgId, bool hasNew)
    {
        using var conn = pgDb.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.carousel_settings (website_type, org_id, has_new_listings)
            VALUES ('broker', @orgId, @hasNew)
            ON CONFLICT (org_id) DO UPDATE
            SET has_new_listings = @hasNew,
                updated_at       = now()
            """, new { orgId, hasNew });
    }

    // ── Location Videos ───────────────────────────────────────────────────────────────

    public async Task<int?> GetIdAccountGroupAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.ExecuteScalarAsync<int?>("""
            SELECT TOP 1 IdAccountGroup
            FROM   Admin_Internal_AccountWebsiteLink
            WHERE  IdWebSite = @idWebsite
            """, new { idWebsite });
    }

    public async Task<IEnumerable<VideoRegion>> GetVideoLocationsAsync(int idAccountGroup)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<VideoRegion>("""
            SELECT IdRegion, RegionName, IdAccountGroup
            FROM   BrokerWebsite_GTS_LocationVideoRegions
            WHERE  IdAccountGroup = @idAccountGroup
            ORDER  BY RegionName
            """, new { idAccountGroup });
    }

    public async Task<IEnumerable<VideoSlide>> GetVideoSlidesByRegionAsync(int regionId)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<VideoSlide>("""
            SELECT IdSlide, Title, ImageURL, VideoURL, Region, IdRegion, SeoPath, ClickThroughLink
            FROM   BrokerWebsite_GTS_LocationVideoSlides
            WHERE  IdRegion = @regionId
            ORDER  BY IdSlide
            """, new { regionId });
    }

    // ── Navigation ─────────────────────────────────────────────────────────────────

    public async Task<NavigationPages?> GetNavigationAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<NavigationPages>("""
            SELECT CurrentPages, AreServiceAreaNodesValid
            FROM   BrokerWebsite_PageManager
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SaveNavigationAsync(int idWebsite, string? currentPages)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_PageManager WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_PageManager
                SET    CurrentPages = @currentPages
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_PageManager (IdWebsite, CurrentPages)
                VALUES (@idWebsite, @currentPages)
            """, new { idWebsite, currentPages });
    }

    public async Task SetServiceAreasValidAsync(int idWebsite, bool valid)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_PageManager WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_PageManager
                SET    AreServiceAreaNodesValid = @valid
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_PageManager (IdWebsite, AreServiceAreaNodesValid)
                VALUES (@idWebsite, @valid)
            """, new { idWebsite, valid });
    }

    // ── Custom Pages ───────────────────────────────────────────────────────────────

    public async Task<IEnumerable<CustomPage>> GetCustomPagesAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<CustomPage>("""
            SELECT Id, Uuid, Title, Text, Enabled, PreviewUrl, Meta, LastUpdated
            FROM   BrokerWebsite_CustomPage
            WHERE  IdWebsite = @idWebsite
            ORDER  BY Id
            """, new { idWebsite });
    }

    public async Task<CustomPage?> GetCustomPageByIdAsync(int idWebsite, int id)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<CustomPage>("""
            SELECT Id, Uuid, Title, Text, Enabled, PreviewUrl, Meta, LastUpdated
            FROM   BrokerWebsite_CustomPage
            WHERE  IdWebsite = @idWebsite AND Id = @id
            """, new { idWebsite, id });
    }

    public async Task<int> CreateCustomPageAsync(int idWebsite, SaveCustomPageRequest req)
    {
        using var conn = db.Create();
        return await conn.ExecuteScalarAsync<int>("""
            INSERT INTO BrokerWebsite_CustomPage
                (IdWebsite, Title, Text, Enabled, PreviewUrl, LastUpdated)
            OUTPUT INSERTED.Id
            VALUES
                (@idWebsite, @Title, @Text, @Enabled, @PreviewUrl, GETDATE())
            """, new { idWebsite, req.Title, req.Text, req.Enabled, req.PreviewUrl });
    }

    public async Task UpdateCustomPageAsync(int idWebsite, int id, SaveCustomPageRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_CustomPage
            SET    Title       = @Title,
                   Text        = @Text,
                   Enabled     = @Enabled,
                   PreviewUrl  = @PreviewUrl,
                   LastUpdated = GETDATE()
            WHERE  IdWebsite = @idWebsite AND Id = @id
            """, new { idWebsite, id, req.Title, req.Text, req.Enabled, req.PreviewUrl });
    }

    public async Task DeleteCustomPageAsync(int idWebsite, int id)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM BrokerWebsite_CustomPage
            WHERE  IdWebsite = @idWebsite AND Id = @id
            """, new { idWebsite, id });
    }

    public async Task SaveCustomPageMetaAsync(int idWebsite, int id, string? meta)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_CustomPage
            SET    Meta        = @meta,
                   LastUpdated = GETDATE()
            WHERE  IdWebsite = @idWebsite AND Id = @id
            """, new { idWebsite, id, meta });
    }

    // ── IdAppuser resolver ─────────────────────────────────────────────────────────

    public async Task<int?> GetIdAppuserAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.ExecuteScalarAsync<int?>("""
            SELECT TOP 1 IdAppuser
            FROM   BrokerWebsite_AdminUsers
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    // ── Testimonials ───────────────────────────────────────────────────────────────

    public async Task<IEnumerable<Testimonial>> GetTestimonialsAsync(int idAppuser)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<Testimonial>("""
            SELECT Id, IdAppuser, Name, Comment, DateCreated
            FROM   AppUser_Testimonials
            WHERE  IdAppuser = @idAppuser
            ORDER  BY DateCreated DESC, Id DESC
            """, new { idAppuser });
    }

    public async Task<int> CreateTestimonialAsync(int idAppuser, SaveTestimonialRequest req)
    {
        using var conn = db.Create();
        return await conn.ExecuteScalarAsync<int>("""
            DECLARE @newId INT = (SELECT ISNULL(MAX(Id), 0) + 1 FROM AppUser_Testimonials)
            INSERT INTO AppUser_Testimonials (Id, IdAppuser, Name, Comment, DateCreated)
            VALUES (@newId, @idAppuser, @Name, @Comment, @DateCreated)
            SELECT @newId
            """, new
        {
            idAppuser, req.Name, req.Comment,
            DateCreated = req.DateCreated ?? DateTime.UtcNow
        });
    }

    public async Task UpdateTestimonialAsync(int idAppuser, int id, SaveTestimonialRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE AppUser_Testimonials
            SET    Name        = @Name,
                   Comment     = @Comment,
                   DateCreated = @DateCreated
            WHERE  IdAppuser = @idAppuser AND Id = @id
            """, new
        {
            idAppuser, id, req.Name, req.Comment,
            DateCreated = req.DateCreated ?? DateTime.UtcNow
        });
    }

    public async Task DeleteTestimonialAsync(int idAppuser, int id)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM AppUser_Testimonials
            WHERE  IdAppuser = @idAppuser AND Id = @id
            """, new { idAppuser, id });
    }

    // ── Press Items ────────────────────────────────────────────────────────────────

    public async Task<IEnumerable<PressItem>> GetPressItemsAsync(int idAppuser)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<PressItem>("""
            SELECT Id, IdAppuser, Title, Image, Description, Source, Url, DateCreated
            FROM   AppUser_Press
            WHERE  IdAppuser = @idAppuser
            ORDER  BY DateCreated DESC, Id DESC
            """, new { idAppuser });
    }

    public async Task<int> CreatePressItemAsync(int idAppuser, SavePressItemRequest req)
    {
        using var conn = db.Create();
        return await conn.ExecuteScalarAsync<int>("""
            DECLARE @newId INT = (SELECT ISNULL(MAX(Id), 0) + 1 FROM AppUser_Press)
            INSERT INTO AppUser_Press (Id, IdAppuser, Title, Image, Description, Source, Url, DateCreated)
            VALUES (@newId, @idAppuser, @Title, @Image, @Description, @Source, @Url, @DateCreated)
            SELECT @newId
            """, new
        {
            idAppuser, req.Title, req.Image, req.Description,
            req.Source, req.Url,
            DateCreated = req.DateCreated ?? DateTime.UtcNow
        });
    }

    public async Task UpdatePressItemAsync(int idAppuser, int id, SavePressItemRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE AppUser_Press
            SET    Title       = @Title,
                   Image       = @Image,
                   Description = @Description,
                   Source      = @Source,
                   Url         = @Url,
                   DateCreated = @DateCreated
            WHERE  IdAppuser = @idAppuser AND Id = @id
            """, new
        {
            idAppuser, id, req.Title, req.Image, req.Description,
            req.Source, req.Url,
            DateCreated = req.DateCreated ?? DateTime.UtcNow
        });
    }

    public async Task DeletePressItemAsync(int idAppuser, int id)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM AppUser_Press
            WHERE  IdAppuser = @idAppuser AND Id = @id
            """, new { idAppuser, id });
    }

    // ── Broker Publish Flow ────────────────────────────────────────────────────────

    public async Task<BrokerPublishStatus> GetPublishStatusAsync(int idWebsite)
    {
        using var conn = db.Create();

        var lastPublish = await conn.ExecuteScalarAsync<DateTime?>("""
            SELECT TOP 1 PublishDate
            FROM   BrokerWebsite_Publish_Log
            WHERE  IdWebsite = @idWebsite
            ORDER  BY PublishDate DESC
            """, new { idWebsite });

        var lastLaunch = await conn.ExecuteScalarAsync<DateTime?>("""
            SELECT TOP 1 LaunchDate
            FROM   BrokerWebsite_Launch_Log
            WHERE  IdWebsite = @idWebsite
            ORDER  BY LaunchDate DESC
            """, new { idWebsite });

        var trial = await conn.QueryFirstOrDefaultAsync<(bool IsPaymentCompleted, DateTime TrialEndDate)>("""
            SELECT IsPaymentCompleted, TrialEndDate
            FROM   BrokerWebsite_TrialPeriod
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });

        var domainName = await conn.QueryFirstOrDefaultAsync<string?>("""
            SELECT DomainName
            FROM   BrokerWebsite_Domain
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });

        var publishEnabled  = true;
        var purchaseEnabled = !trial.IsPaymentCompleted && DateTime.UtcNow >= trial.TrialEndDate;
        var launchEnabled   = trial.IsPaymentCompleted && !string.IsNullOrEmpty(domainName) && lastLaunch is null;

        return new BrokerPublishStatus(publishEnabled, purchaseEnabled, launchEnabled, lastPublish, lastLaunch);
    }

    public async Task RecordPublishAsync(int idWebsite)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO BrokerWebsite_Publish_Log (IdWebsite, PublishDate)
            VALUES (@idWebsite, GETDATE())
            """, new { idWebsite });
    }

    public async Task RecordLaunchAsync(int idWebsite)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO BrokerWebsite_Launch_Log (IdWebsite, LaunchDate)
            VALUES (@idWebsite, GETDATE())
            """, new { idWebsite });
    }

    public async Task<BrokerLaunchInfo> GetLaunchInfoAsync(int idWebsite)
    {
        using var conn = db.Create();

        var agentCount = await conn.ExecuteScalarAsync<int>("""
            SELECT COUNT(*) FROM BrokerWebsite_AgentWebsiteCreatedLog
            WHERE  IdWebsite = @idWebsite AND Status = 1
            """, new { idWebsite });

        var mlsCount = await conn.ExecuteScalarAsync<int>("""
            SELECT COUNT(*) FROM BrokerWebsite_MLS
            WHERE  IdWebsite = @idWebsite AND IsActive = 1
            """, new { idWebsite });

        return new BrokerLaunchInfo(agentCount, mlsCount);
    }

    public async Task<BrokerTrialPeriod?> GetTrialPeriodAsync(int idAppUser, int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<BrokerTrialPeriod>("""
            SELECT Id, IdWebsite, TrialStartDate, TrialEndDate,
                   IsPaymentCompleted, IsBrokerWebsiteVisited
            FROM   BrokerWebsite_TrialPeriod
            WHERE  IdAppUser = @idAppUser AND IdWebsite = @idWebsite
            """, new { idAppUser, idWebsite });
    }

    public async Task SaveTrialPeriodAsync(int idAppUser, int idWebsite, SaveTrialPeriodRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_TrialPeriod WHERE IdAppUser = @idAppUser AND IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_TrialPeriod
                SET    TrialStartDate          = @TrialStartDate,
                       TrialEndDate            = @TrialEndDate,
                       IsPaymentCompleted      = @IsPaymentCompleted,
                       IsBrokerWebsiteVisited  = @IsBrokerWebsiteVisited
                WHERE  IdAppUser = @idAppUser AND IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_TrialPeriod
                    (IdAppUser, IdWebsite, TrialStartDate, TrialEndDate, IsPaymentCompleted, IsBrokerWebsiteVisited, DateCreated)
                VALUES
                    (@idAppUser, @idWebsite, @TrialStartDate, @TrialEndDate, @IsPaymentCompleted, @IsBrokerWebsiteVisited, GETDATE())
            """, new
        {
            idAppUser, idWebsite,
            req.TrialStartDate, req.TrialEndDate,
            req.IsPaymentCompleted, req.IsBrokerWebsiteVisited
        });
    }

    // ── Style Section ──────────────────────────────────────────────────────────────

    public async Task<BrokerStyleSection?> GetStyleSectionAsync(int idWebsite)
    {
        using var conn = db.Create();
        var json = await conn.ExecuteScalarAsync<string?>("""
            SELECT StyleSectionJson
            FROM   BrokerWebsite_StyleSection
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
        return json is null ? null : new BrokerStyleSection(json);
    }

    public async Task SaveStyleSectionAsync(int idWebsite, string? json)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_StyleSection WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_StyleSection
                SET    StyleSectionJson = @json
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_StyleSection (IdWebsite, StyleSectionJson)
                VALUES (@idWebsite, @json)
            """, new { idWebsite, json });
    }

    // ── Footer Text ────────────────────────────────────────────────────────────────

    public async Task<BrokerFooterText?> GetFooterTextAsync(int idWebsite)
    {
        using var conn = db.Create();
        var text = await conn.ExecuteScalarAsync<string?>("""
            SELECT FooterText
            FROM   BrokerWebsite_FooterText
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
        return text is null ? null : new BrokerFooterText(text);
    }

    public async Task SaveFooterTextAsync(int idWebsite, string? text)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_FooterText WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_FooterText
                SET    FooterText = @text
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_FooterText (IdWebsite, FooterText)
                VALUES (@idWebsite, @text)
            """, new { idWebsite, text });
    }

    // ── Setup Status ───────────────────────────────────────────────────────────────

    public async Task<BrokerSetupStatus> GetSetupStatusAsync(int idWebsite)
    {
        using var conn = db.Create();
        var completed = await conn.ExecuteScalarAsync<bool?>("""
            SELECT IsBrokerageSettingsCompleted
            FROM   BrokerWebsite_BrokerageSettingsPageStatus
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
        return new BrokerSetupStatus(completed ?? false);
    }

    public async Task MarkSetupCompletedAsync(int idWebsite, bool completed)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_BrokerageSettingsPageStatus WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_BrokerageSettingsPageStatus
                SET    IsBrokerageSettingsCompleted = @completed
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_BrokerageSettingsPageStatus (IdWebsite, IsBrokerageSettingsCompleted)
                VALUES (@idWebsite, @completed)
            """, new { idWebsite, completed });
    }

    // ── Brokerage Address ──────────────────────────────────────────────────────────

    public async Task<BrokerAddress?> GetAddressAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<BrokerAddress>("""
            SELECT Address, City, State, Zipcode
            FROM   BrokerWebsite_Settings_Address
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SaveAddressAsync(int idWebsite, BrokerAddress req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_Settings_Address WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_Settings_Address
                SET    Address = @Address,
                       City    = @City,
                       State   = @State,
                       Zipcode = @Zipcode
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_Settings_Address (IdWebsite, Address, City, State, Zipcode)
                VALUES (@idWebsite, @Address, @City, @State, @Zipcode)
            """, new { idWebsite, req.Address, req.City, req.State, req.Zipcode });
    }
}
