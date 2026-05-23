using VelocityCRM.Core.Entities;

namespace VelocityCRM.Core.Interfaces;

public interface IAuthService
{
    Task<TokenPair> LoginAsync(string email, string password, string? ipAddress, string? userAgent);

    Task<TokenPair> RefreshAsync(string refreshToken, string? ipAddress, string? userAgent);

    Task LogoutAsync(string refreshToken);

    Task LogoutAllAsync(Guid agentId);

    Task ChangePasswordAsync(Guid agentId, string currentPassword, string newPassword);

    Task ForgotPasswordAsync(string email);
    Task ResetPasswordAsync(string rawToken, string newPassword);

    Task<(string InviteLink, DateTime ExpiresAt)> InviteAgentAsync(Guid adminAgentId, Guid targetAgentId);
    Task RedeemInviteAsync(string rawToken, string newPassword);

    Task<(string Token, DateTime ExpiresAt)> CreateImpersonateTokenAsync(Guid adminAgentId, Guid targetAgentId);
    Task<TokenPair> RedeemImpersonateTokenAsync(string rawToken, string? ipAddress, string? userAgent);
}
