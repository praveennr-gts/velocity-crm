namespace VelocityCRM.Core.Deals;

public interface IDealRepository
{
    Task<IEnumerable<Deal>> ListAsync(Guid orgId, Guid agentId, string? contactId, string? stage, int limit, int offset);
    Task<Deal?>             GetAsync(Guid orgId, Guid agentId, Guid id);
    Task<Deal>              CreateAsync(Deal deal);
    Task<Deal?>             UpdateAsync(Deal deal);
    Task<bool>              DeleteAsync(Guid orgId, Guid agentId, Guid id);
}
