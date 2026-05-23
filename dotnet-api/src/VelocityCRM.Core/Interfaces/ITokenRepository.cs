namespace VelocityCRM.Core.Interfaces;

public interface ITokenRepository
{
    Task StoreRefreshTokenAsync(Guid agentId, Guid orgId, string tokenHash,
        DateTime expiresAt, string? ipAddress, string? userAgent);

    Task<(Guid AgentId, Guid OrgId)?> ValidateRefreshTokenAsync(string tokenHash);

    Task RevokeRefreshTokenAsync(string tokenHash);

    Task RevokeAllRefreshTokensAsync(Guid agentId);

    Task StorePasswordResetTokenAsync(Guid agentId, string tokenHash, DateTime expiresAt);

    Task<Guid?> ValidatePasswordResetTokenAsync(string tokenHash);

    Task MarkPasswordResetTokenUsedAsync(string tokenHash);

    Task StoreInviteTokenAsync(Guid agentId, string tokenHash, DateTime expiresAt);
    Task<Guid?> ValidateInviteTokenAsync(string tokenHash);
    Task MarkInviteTokenUsedAsync(string tokenHash);

    Task StoreImpersonateTokenAsync(Guid targetAgentId, Guid createdBy, string tokenHash, DateTime expiresAt);
    Task<(Guid TargetAgentId, Guid CreatedBy)?> ValidateImpersonateTokenAsync(string tokenHash);
    Task MarkImpersonateTokenUsedAsync(string tokenHash);
}
