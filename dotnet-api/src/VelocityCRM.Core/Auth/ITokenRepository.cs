namespace VelocityCRM.Core.Auth;

public interface ITokenRepository
{
    Task StoreRefreshTokenAsync(Guid appUserId, Guid orgId, string tokenHash,
        DateTime expiresAt, string? ipAddress, string? userAgent);
    Task<(Guid AppUserId, Guid OrgId)?> ValidateRefreshTokenAsync(string tokenHash);
    Task RevokeRefreshTokenAsync(string tokenHash);
    Task RevokeAllRefreshTokensAsync(Guid appUserId);

    Task StorePasswordResetTokenAsync(Guid appUserId, string tokenHash, DateTime expiresAt);
    Task<Guid?> ValidatePasswordResetTokenAsync(string tokenHash);
    Task MarkPasswordResetTokenUsedAsync(string tokenHash);

    Task StoreInviteTokenAsync(Guid appUserId, string tokenHash, DateTime expiresAt,
        Guid? invitedBy, Guid? orgId, string? role, string? email);
    Task<Guid?> ValidateInviteTokenAsync(string tokenHash);
    Task MarkInviteTokenUsedAsync(string tokenHash);

    Task StoreImpersonateTokenAsync(Guid targetAppUserId, Guid createdBy, string tokenHash, DateTime expiresAt);
    Task<(Guid TargetAppUserId, Guid CreatedBy)?> ValidateImpersonateTokenAsync(string tokenHash);
    Task MarkImpersonateTokenUsedAsync(string tokenHash);

    Task StoreEmailVerificationTokenAsync(Guid appUserId, string rawToken, DateTime expiresAt);
    Task<Guid?> ValidateEmailVerificationTokenAsync(string rawToken);
    Task MarkEmailVerificationTokenUsedAsync(string rawToken);
    Task InvalidateEmailVerificationTokensAsync(Guid appUserId);
}
