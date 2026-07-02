namespace VelocityCRM.Core.Users;

public interface IUserRepository
{
    Task<IEnumerable<OrgUser>> ListAsync(Guid orgId, string? role, string? status, string? userType, int page, int pageSize);
    Task<OrgUser?>              GetAsync(Guid orgId, Guid userId);
    Task<bool>                  UpdateProfileAsync(Guid orgId, Guid userId, string? firstName, string? lastName, string? phone, string? agentTitle);
    Task<bool>                  UpdateStatusAsync(Guid orgId, Guid userId, string status);
    Task<bool>                  UpdateRoleAsync(Guid orgId, Guid userId, string role);
}
