namespace VelocityCRM.Core.CustomPages;

public interface ICustomPagesRepository
{
    Task<IEnumerable<CustomPageDto>> GetCustomPagesAsync(Guid orgId);
    Task<CustomPageDto?>             GetCustomPageByIdAsync(Guid orgId, Guid id);
    Task<Guid>                       CreateCustomPageAsync(Guid orgId, SaveCustomPageRequest req);
    Task                             UpdateCustomPageAsync(Guid orgId, Guid id, SaveCustomPageRequest req);
    Task                             DeleteCustomPageAsync(Guid orgId, Guid id);
    Task                             SaveCustomPageMetaAsync(Guid orgId, Guid id, string? meta);
}
