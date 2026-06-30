using Dapper;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.WebsiteStudio;

public class WebsiteStudioRepository(LegacyDbConnectionFactory db) : IWebsiteStudioRepository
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
            WHERE  IdWebsite = @idWebsite AND (IsDeleted = 0 OR IsDeleted IS NULL)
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
            WHERE  IdWebsite = @idWebsite AND TemplateId = @templateId
              AND  (IsDeleted = 0 OR IsDeleted IS NULL)
            """, new { idWebsite, templateId });
    }

    public async Task<int> SaveHomepageTemplateAsync(int idWebsite, SaveHomepageTemplateRequest req, int? templateId = null)
    {
        using var conn = db.Create();

        if (templateId.HasValue)
        {
            await conn.ExecuteAsync("""
                UPDATE BrokerWebsite_HomePageTemplates
                SET    IdCategory    = @IdCategory,
                       Title         = @Title,
                       PrimaryColor  = @PrimaryColor,
                       SecondaryColor = @SecondaryColor,
                       TertiaryColor = @TertiaryColor,
                       AccentColor   = @AccentColor,
                       PrimaryFont   = @PrimaryFont,
                       SecondaryFont = @SecondaryFont,
                       UserTheme     = @UserTheme,
                       PreviewImage  = @PreviewImage,
                       Sections      = @Sections,
                       DateUpdated   = GETDATE()
                WHERE  IdWebsite = @idWebsite AND TemplateId = @templateId
                  AND  (IsDeleted = 0 OR IsDeleted IS NULL)
                """, new
            {
                idWebsite, templateId,
                req.IdCategory, req.Title,
                req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
                req.PrimaryFont, req.SecondaryFont,
                req.UserTheme, req.PreviewImage, req.Sections
            });
            return templateId.Value;
        }

        return await conn.ExecuteScalarAsync<int>("""
            INSERT INTO BrokerWebsite_HomePageTemplates
                (IdCategory, Title, PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                 PrimaryFont, SecondaryFont, UserTheme, PreviewImage, Sections,
                 IdWebsite, IsCurrentTemplate, IsDeleted, DateCreated, DateUpdated)
            OUTPUT INSERTED.TemplateId
            VALUES
                (@IdCategory, @Title, @PrimaryColor, @SecondaryColor, @TertiaryColor, @AccentColor,
                 @PrimaryFont, @SecondaryFont, @UserTheme, @PreviewImage, @Sections,
                 @idWebsite, 0, 0, GETDATE(), GETDATE())
            """, new
        {
            idWebsite,
            req.IdCategory, req.Title,
            req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
            req.PrimaryFont, req.SecondaryFont,
            req.UserTheme, req.PreviewImage, req.Sections
        });
    }

    public async Task ActivateHomepageTemplateAsync(int idWebsite, int templateId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 0
            WHERE  IdWebsite = @idWebsite

            UPDATE BrokerWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 1, DateActivated = GETDATE(), DateUpdated = GETDATE()
            WHERE  IdWebsite = @idWebsite AND TemplateId = @templateId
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

    public async Task<SeoSettings?> GetSeoAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<SeoSettings>("""
            SELECT HomePagePMT, HomePagePMD,
                   SearchResultsPagePMT, SearchResultsPagePMD,
                   ListingDetailsPagePMT, ListingDetailsPagePMD,
                   AgentResultsPagePMT, AgentResultsPagePMD,
                   AgentProfilePagePMT, AgentProfilePagePMD,
                   OfficeResultsPagePMT, OfficeResultsPagePMD,
                   OfficeProfilePagePMT, OfficeProfilePagePMD
            FROM   BrokerWebsite_SettingsSEO
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SaveSeoAsync(int idWebsite, SeoSettings seo)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_SettingsSEO WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_SettingsSEO
                SET    HomePagePMT              = @HomePagePMT,
                       HomePagePMD              = @HomePagePMD,
                       SearchResultsPagePMT     = @SearchResultsPagePMT,
                       SearchResultsPagePMD     = @SearchResultsPagePMD,
                       ListingDetailsPagePMT    = @ListingDetailsPagePMT,
                       ListingDetailsPagePMD    = @ListingDetailsPagePMD,
                       AgentResultsPagePMT      = @AgentResultsPagePMT,
                       AgentResultsPagePMD      = @AgentResultsPagePMD,
                       AgentProfilePagePMT      = @AgentProfilePagePMT,
                       AgentProfilePagePMD      = @AgentProfilePagePMD,
                       OfficeResultsPagePMT     = @OfficeResultsPagePMT,
                       OfficeResultsPagePMD     = @OfficeResultsPagePMD,
                       OfficeProfilePagePMT     = @OfficeProfilePagePMT,
                       OfficeProfilePagePMD     = @OfficeProfilePagePMD
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_SettingsSEO
                    (IdWebsite, HomePagePMT, HomePagePMD,
                     SearchResultsPagePMT, SearchResultsPagePMD,
                     ListingDetailsPagePMT, ListingDetailsPagePMD,
                     AgentResultsPagePMT, AgentResultsPagePMD,
                     AgentProfilePagePMT, AgentProfilePagePMD,
                     OfficeResultsPagePMT, OfficeResultsPagePMD,
                     OfficeProfilePagePMT, OfficeProfilePagePMD)
                VALUES
                    (@idWebsite, @HomePagePMT, @HomePagePMD,
                     @SearchResultsPagePMT, @SearchResultsPagePMD,
                     @ListingDetailsPagePMT, @ListingDetailsPagePMD,
                     @AgentResultsPagePMT, @AgentResultsPagePMD,
                     @AgentProfilePagePMT, @AgentProfilePagePMD,
                     @OfficeResultsPagePMT, @OfficeResultsPagePMD,
                     @OfficeProfilePagePMT, @OfficeProfilePagePMD)
            """, new
        {
            idWebsite,
            seo.HomePagePMT, seo.HomePagePMD,
            seo.SearchResultsPagePMT, seo.SearchResultsPagePMD,
            seo.ListingDetailsPagePMT, seo.ListingDetailsPagePMD,
            seo.AgentResultsPagePMT, seo.AgentResultsPagePMD,
            seo.AgentProfilePagePMT, seo.AgentProfilePagePMD,
            seo.OfficeResultsPagePMT, seo.OfficeResultsPagePMD,
            seo.OfficeProfilePagePMT, seo.OfficeProfilePagePMD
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
            SELECT DomainName, IsOwnDomain, IsSslEnabled, IsSslAdded
            FROM   BrokerWebsite_Domain
            WHERE  IdWebsite = @idWebsite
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

    // ── Carousel Slides ───────────────────────────────────────────────────────────────

    public async Task<IEnumerable<CarouselSlide>> GetCarouselSlidesAsync(int idWebsite, string? type)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<CarouselSlide>("""
            SELECT IdSlide, IdListing, Title, Type, ImageURL, ClickThroughLink,
                   VideoUrl, IdWebsite, Active, OrderNo, Location
            FROM   BrokerWebsiteMediaCarousel_Slides
            WHERE  IdWebsite = @idWebsite
              AND  (@type IS NULL OR Type = @type)
            ORDER  BY OrderNo, IdSlide
            """, new { idWebsite, type });
    }

    public async Task<CarouselSlide?> GetCarouselSlideByIdAsync(int idWebsite, int slideId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<CarouselSlide>("""
            SELECT IdSlide, IdListing, Title, Type, ImageURL, ClickThroughLink,
                   VideoUrl, IdWebsite, Active, OrderNo, Location
            FROM   BrokerWebsiteMediaCarousel_Slides
            WHERE  IdWebsite = @idWebsite AND IdSlide = @slideId
            """, new { idWebsite, slideId });
    }

    public async Task<int> CreateCarouselSlideAsync(int idWebsite, SaveSlideRequest req)
    {
        using var conn = db.Create();
        return await conn.ExecuteScalarAsync<int>("""
            INSERT INTO BrokerWebsiteMediaCarousel_Slides
                (IdListing, Title, Type, ImageURL, ClickThroughLink,
                 VideoUrl, IdWebsite, Active, OrderNo, Location)
            OUTPUT INSERTED.IdSlide
            VALUES
                (@IdListing, @Title, @Type, @ImageURL, @ClickThroughLink,
                 @VideoUrl, @idWebsite, 'Y',
                 (SELECT ISNULL(MAX(OrderNo), 0) + 1
                  FROM   BrokerWebsiteMediaCarousel_Slides
                  WHERE  IdWebsite = @idWebsite),
                 @Location)
            """, new
        {
            idWebsite,
            req.IdListing, req.Title, req.Type,
            req.ImageURL, req.ClickThroughLink, req.VideoUrl, req.Location
        });
    }

    public async Task UpdateCarouselSlideAsync(int idWebsite, int slideId, SaveSlideRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsiteMediaCarousel_Slides
            SET    IdListing        = @IdListing,
                   Title            = @Title,
                   Type             = @Type,
                   ImageURL         = @ImageURL,
                   ClickThroughLink = @ClickThroughLink,
                   VideoUrl         = @VideoUrl,
                   Location         = @Location
            WHERE  IdWebsite = @idWebsite AND IdSlide = @slideId
            """, new
        {
            idWebsite, slideId,
            req.IdListing, req.Title, req.Type,
            req.ImageURL, req.ClickThroughLink, req.VideoUrl, req.Location
        });
    }

    public async Task ActivateCarouselSlidesAsync(int idWebsite, string? type, bool active)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsiteMediaCarousel_Slides
            SET    Active = @active
            WHERE  IdWebsite = @idWebsite
              AND  (@type IS NULL OR Type = @type)
            """, new { idWebsite, type, active = active ? "Y" : "N" });
    }

    public async Task DeleteCarouselSlideAsync(int idWebsite, int slideId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM BrokerWebsiteMediaCarousel_Slides
            WHERE  IdWebsite = @idWebsite AND IdSlide = @slideId
            """, new { idWebsite, slideId });
    }

    public async Task ReorderCarouselSlidesAsync(int idWebsite, IEnumerable<SlideOrderItem> orders)
    {
        using var conn = db.Create();
        foreach (var item in orders)
        {
            await conn.ExecuteAsync("""
                UPDATE BrokerWebsiteMediaCarousel_Slides
                SET    OrderNo = @OrderNo
                WHERE  IdWebsite = @idWebsite AND IdSlide = @IdSlide
                """, new { idWebsite, item.IdSlide, item.OrderNo });
        }
    }

    // ── Carousel Display Options ───────────────────────────────────────────────────────────

    public async Task<CarouselDisplayOption?> GetCarouselDisplayOptionAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<CarouselDisplayOption>("""
            SELECT ActiveMedia, Listing, Neighborhood, Custom,
                   AutoActivate, AutoUpdateListings, UseMediaInRandomOrder
            FROM   BrokerWebsiteMediaCarousel_DisplayOption
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SaveCarouselDisplayOptionAsync(int idWebsite, CarouselDisplayOption opt)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsiteMediaCarousel_DisplayOption WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsiteMediaCarousel_DisplayOption
                SET    ActiveMedia           = @ActiveMedia,
                       Listing               = @Listing,
                       Neighborhood          = @Neighborhood,
                       Custom                = @Custom,
                       AutoActivate          = @AutoActivate,
                       AutoUpdateListings    = @AutoUpdateListings,
                       UseMediaInRandomOrder = @UseMediaInRandomOrder
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsiteMediaCarousel_DisplayOption
                    (IdWebsite, ActiveMedia, Listing, Neighborhood, Custom,
                     AutoActivate, AutoUpdateListings, UseMediaInRandomOrder)
                VALUES
                    (@idWebsite, @ActiveMedia, @Listing, @Neighborhood, @Custom,
                     @AutoActivate, @AutoUpdateListings, @UseMediaInRandomOrder)
            """, new
        {
            idWebsite,
            opt.ActiveMedia, opt.Listing, opt.Neighborhood, opt.Custom,
            opt.AutoActivate, opt.AutoUpdateListings, opt.UseMediaInRandomOrder
        });
    }

    // ── Carousel Settings (auto-activate + feed) ──────────────────────────────────────────

    public async Task<CarouselSettings?> GetCarouselSettingsAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<CarouselSettings>("""
            SELECT AutoActivate, FeedListingIds, HasNewListingsBeenAdded
            FROM   BrokerWebsiteMediaCarousel_Settings
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SetAutoActivateAsync(int idWebsite, bool autoActivate)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsiteMediaCarousel_Settings WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsiteMediaCarousel_Settings
                SET    AutoActivate = @autoActivate
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsiteMediaCarousel_Settings (IdWebsite, AutoActivate)
                VALUES (@idWebsite, @autoActivate)
            """, new { idWebsite, autoActivate });
    }

    public async Task SetHasNewListingsBeenAddedAsync(int idWebsite, bool hasNew)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsiteMediaCarousel_Settings WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsiteMediaCarousel_Settings
                SET    HasNewListingsBeenAdded = @hasNew
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsiteMediaCarousel_Settings (IdWebsite, HasNewListingsBeenAdded)
                VALUES (@idWebsite, @hasNew)
            """, new { idWebsite, hasNew });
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
}
