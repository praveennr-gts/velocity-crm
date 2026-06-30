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
    Task<SeoSettingsResponse> GetSeoAsync(int idWebsite);
    Task                      SaveSeoAsync(int idWebsite, SeoSettings seo);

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

    // Navigation
    Task<NavigationPages?> GetNavigationAsync(int idWebsite);
    Task                   SaveNavigationAsync(int idWebsite, string? currentPages);
    Task                   SetServiceAreasValidAsync(int idWebsite, bool valid);

    // Custom pages
    Task<IEnumerable<CustomPage>> GetCustomPagesAsync(int idWebsite);
    Task<CustomPage?>             GetCustomPageByIdAsync(int idWebsite, int id);
    Task<int>                     CreateCustomPageAsync(int idWebsite, SaveCustomPageRequest req);
    Task                          UpdateCustomPageAsync(int idWebsite, int id, SaveCustomPageRequest req);
    Task                          DeleteCustomPageAsync(int idWebsite, int id);
    Task                          SaveCustomPageMetaAsync(int idWebsite, int id, string? meta);

    // IdAppuser resolver (testimonials + press are keyed by IdAppuser, not IdWebsite)
    Task<int?> GetIdAppuserAsync(int idWebsite);

    // Testimonials
    Task<IEnumerable<Testimonial>> GetTestimonialsAsync(int idAppuser);
    Task<int>                      CreateTestimonialAsync(int idAppuser, SaveTestimonialRequest req);
    Task                           UpdateTestimonialAsync(int idAppuser, int id, SaveTestimonialRequest req);
    Task                           DeleteTestimonialAsync(int idAppuser, int id);

    // Press
    Task<IEnumerable<PressItem>> GetPressItemsAsync(int idAppuser);
    Task<int>                    CreatePressItemAsync(int idAppuser, SavePressItemRequest req);
    Task                         UpdatePressItemAsync(int idAppuser, int id, SavePressItemRequest req);
    Task                         DeletePressItemAsync(int idAppuser, int id);

    // Broker publish flow
    Task<BrokerPublishStatus> GetPublishStatusAsync(int idWebsite);
    Task                      RecordPublishAsync(int idWebsite);
    Task                      RecordLaunchAsync(int idWebsite);
    Task<BrokerLaunchInfo>    GetLaunchInfoAsync(int idWebsite);
    Task<BrokerTrialPeriod?>  GetTrialPeriodAsync(int idAppUser, int idWebsite);
    Task                      SaveTrialPeriodAsync(int idAppUser, int idWebsite, SaveTrialPeriodRequest req);

    // Style section (homepage designer JSON blob)
    Task<BrokerStyleSection?> GetStyleSectionAsync(int idWebsite);
    Task                      SaveStyleSectionAsync(int idWebsite, string? json);

    // Footer text
    Task<BrokerFooterText?> GetFooterTextAsync(int idWebsite);
    Task                    SaveFooterTextAsync(int idWebsite, string? text);

    // Setup completion flag
    Task<BrokerSetupStatus> GetSetupStatusAsync(int idWebsite);
    Task                    MarkSetupCompletedAsync(int idWebsite, bool completed);

    // Brokerage address
    Task<BrokerAddress?> GetAddressAsync(int idWebsite);
    Task                 SaveAddressAsync(int idWebsite, BrokerAddress req);
}
