namespace VelocityCRM.Core.Auth;

public interface ICredentialRepository
{
    Task<(Credential? Credential, AppUser? AppUser)> FindByEmailAsync(string email);
    Task<(Credential? Credential, AppUser? AppUser)> FindByAppUserIdAsync(Guid appUserId);
    Task CreateAsync(Guid appUserId, string email, string passwordHash);
    Task UpdatePasswordHashAsync(Guid appUserId, string newPasswordHash);
    Task ActivateAsync(Guid appUserId, string passwordHash);
    Task SetActiveAsync(Guid appUserId, bool active);
    Task WireUserIdAsync(Guid appUserId);
}
