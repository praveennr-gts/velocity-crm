namespace VelocityCRM.Core.HomepageTemplates;

public interface IHomepageTemplateRepository
{
    Task<IEnumerable<HomepageTemplateDto>> ListAsync(Guid? orgId, Guid? appUserId, string websiteType);
    Task<HomepageTemplateDto?>             GetByIdAsync(Guid id, Guid? orgId, Guid? appUserId, string websiteType);
    Task<HomepageTemplateDto?>             GetActiveAsync(Guid? orgId, Guid? appUserId, string websiteType);
    Task<Guid>                             CreateAsync(Guid? orgId, Guid? appUserId, string websiteType, SaveHomepageTemplateRequest req);
    Task<bool>                             UpdateAsync(Guid id, Guid? orgId, Guid? appUserId, string websiteType, SaveHomepageTemplateRequest req);
    Task<bool>                             ActivateAsync(Guid id, Guid? orgId, Guid? appUserId, string websiteType);
    Task<bool>                             DeleteAsync(Guid id, Guid? orgId, Guid? appUserId, string websiteType);
}
