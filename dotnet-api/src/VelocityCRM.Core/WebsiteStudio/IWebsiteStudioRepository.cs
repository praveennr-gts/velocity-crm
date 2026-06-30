namespace VelocityCRM.Core.WebsiteStudio;

public interface IWebsiteStudioRepository
{
    // Homepage templates
    Task<IEnumerable<HomepageTemplate>> GetHomepageTemplatesAsync(int idWebsite);
    Task<HomepageTemplate?>             GetHomepageTemplateByIdAsync(int idWebsite, int templateId);
    Task<int>                           SaveHomepageTemplateAsync(int idWebsite, SaveHomepageTemplateRequest req, int? templateId = null);
    Task                                ActivateHomepageTemplateAsync(int idWebsite, int templateId);
    Task                                DeleteHomepageTemplateAsync(int idWebsite, int templateId);

    // Style
    Task<StyleManagement?> GetStyleManagementAsync(int idWebsite);
    Task                   SaveStyleManagementAsync(int idWebsite, StyleManagement style);

    // Fonts
    Task<IEnumerable<WebsiteFont>> GetFontsAsync(int idWebsite);

    // SEO
    Task<SeoSettings?>  GetSeoAsync(int idWebsite);
    Task                SaveSeoAsync(int idWebsite, SeoSettings seo);

    // Google
    Task<GoogleSettings?>  GetGoogleAsync(int idWebsite);
    Task                   SaveGoogleAsync(int idWebsite, GoogleSettings google);

    // Domain
    Task<DomainSettings?>  GetDomainAsync(int idWebsite);
    Task                   SaveDomainAsync(int idWebsite, DomainSettings domain);
    Task<SslTicketStatus?> GetSslTicketStatusAsync(string domainName);
    Task                   SetSslCertificateAsync(int idWebsite, bool isSslAdded, bool isSslEnabled);

    // Colors (global lookups)
    Task<IEnumerable<ColorCollection>> GetColorCollectionsAsync();
    Task<IEnumerable<HeaderStyle>>     GetHeaderStylesAsync();
    Task<IEnumerable<PresetColor>>     GetPresetColorsAsync();

    // Carousel slides
    Task<IEnumerable<CarouselSlide>> GetCarouselSlidesAsync(int idWebsite, string? type);
    Task<CarouselSlide?>             GetCarouselSlideByIdAsync(int idWebsite, int slideId);
    Task<int>                        CreateCarouselSlideAsync(int idWebsite, SaveSlideRequest req);
    Task                             UpdateCarouselSlideAsync(int idWebsite, int slideId, SaveSlideRequest req);
    Task                             ActivateCarouselSlidesAsync(int idWebsite, string? type, bool active);
    Task                             DeleteCarouselSlideAsync(int idWebsite, int slideId);
    Task                             ReorderCarouselSlidesAsync(int idWebsite, IEnumerable<SlideOrderItem> orders);

    // Carousel display options
    Task<CarouselDisplayOption?> GetCarouselDisplayOptionAsync(int idWebsite);
    Task                         SaveCarouselDisplayOptionAsync(int idWebsite, CarouselDisplayOption opt);

    // Carousel settings (auto-activate / feed)
    Task<CarouselSettings?> GetCarouselSettingsAsync(int idWebsite);
    Task                    SetAutoActivateAsync(int idWebsite, bool autoActivate);
    Task                    SetHasNewListingsBeenAddedAsync(int idWebsite, bool hasNew);

    // Location videos
    Task<int?>                     GetIdAccountGroupAsync(int idWebsite);
    Task<IEnumerable<VideoRegion>> GetVideoLocationsAsync(int idAccountGroup);
    Task<IEnumerable<VideoSlide>>  GetVideoSlidesByRegionAsync(int regionId);
}
