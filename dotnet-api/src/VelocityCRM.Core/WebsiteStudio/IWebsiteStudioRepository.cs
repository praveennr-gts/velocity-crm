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
}
