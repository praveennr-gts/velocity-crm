namespace VelocityCRM.Core.Auth;

public interface IPermissionRepository
{
    /// <summary>Returns all permission keys granted to the given role.</summary>
    Task<IReadOnlyList<string>> GetKeysByRoleAsync(string role);
}
