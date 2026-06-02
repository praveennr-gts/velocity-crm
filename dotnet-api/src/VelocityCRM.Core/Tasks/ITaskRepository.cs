namespace VelocityCRM.Core.Tasks;

public interface ITaskRepository
{
    Task<IEnumerable<CrmTask>> ListAsync(Guid orgId, Guid agentId, string? contactId, int limit, int offset);
    Task<CrmTask?>             GetAsync(Guid orgId, Guid agentId, Guid id);
    Task<CrmTask>              CreateAsync(CrmTask task);
    Task<CrmTask?>             UpdateAsync(CrmTask task);
    Task<bool>                 DeleteAsync(Guid orgId, Guid agentId, Guid id);
}
