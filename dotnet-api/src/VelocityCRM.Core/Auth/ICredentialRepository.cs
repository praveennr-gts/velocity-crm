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

    /// <summary>
    /// Email verification: activates both the credential and the app_user row atomically.
    /// Sets credentials.active=true, credentials.email_verified=true,
    /// and app_user.status='active', app_user.email_verified_at=now(), app_user.crm_enabled=true.
    /// </summary>
    Task ActivateByEmailVerificationAsync(Guid appUserId);
}

public record ServiceAreaItem(string Id, string Name);

public record RegisterData(
    string FirstName,
    string LastName,
    string Email,
    string? Phone,
    IReadOnlyList<ServiceAreaItem> ServiceAreas,
    string PasswordHash);
