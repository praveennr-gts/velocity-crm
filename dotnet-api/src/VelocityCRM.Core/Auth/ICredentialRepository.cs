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

    /// <summary>
    /// Self-registration: creates a new solo org, a new app_user, and an inactive credential
    /// in a single transaction. Returns the new app_user id.
    /// </summary>
    Task<Guid> RegisterAppUserAsync(RegisterData data);
}

public record RegisterData(
    string FirstName,
    string LastName,
    string Email,
    string? Phone,
    string? ServiceArea,
    string PasswordHash);
