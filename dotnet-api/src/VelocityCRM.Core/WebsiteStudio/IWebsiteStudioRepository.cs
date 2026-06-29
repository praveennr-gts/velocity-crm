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
}
