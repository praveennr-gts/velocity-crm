namespace VelocityCRM.Core.Users;

public interface IUserContextRepository
{
    Task<IEnumerable<UserContext>> ListAsync(Guid orgId, Guid userId);
    Task<Guid?>                    AddAsync(Guid orgId, Guid userId, AddContextRequest req);
    Task<(bool found, string? error)> RemoveAsync(Guid orgId, Guid userId, Guid contextId);
    Task<bool>                     ActivateAsync(Guid orgId, Guid userId, Guid contextId);
}
