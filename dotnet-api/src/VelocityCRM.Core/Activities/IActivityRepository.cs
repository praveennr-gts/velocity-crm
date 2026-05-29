namespace VelocityCRM.Core.Activities;

public record ActivityListFilter(
    Guid?   ContactId  = null,
    string? Type       = null,
    string? Status     = null,
    string? From       = null,
    string? To         = null,
    string? ExternalId = null,
    string? Direction  = null,
    int     Limit      = 100,
    int     Offset     = 0);

public interface IActivityRepository
{
    Task<IEnumerable<Activity>> ListAsync(Guid orgId, Guid agentId, ActivityListFilter filter);
    Task<Activity?>             GetAsync(Guid orgId, Guid agentId, Guid id);
    Task<Activity>              CreateAsync(Activity activity);
    Task<Activity?>             UpdateAsync(Activity activity);
    Task<bool>                  DeleteAsync(Guid orgId, Guid agentId, Guid id);
}
