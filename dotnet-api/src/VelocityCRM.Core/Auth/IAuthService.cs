namespace VelocityCRM.Core.Auth;

public interface IAuthService
{
    Task<TokenPair> LoginAsync(string email, string password, string? ipAddress, string? userAgent);
    Task<TokenPair> RefreshAsync(string refreshToken, string? ipAddress, string? userAgent);
    Task LogoutAsync(string refreshToken);
    Task LogoutAllAsync(Guid appUserId);
    Task ChangePasswordAsync(Guid appUserId, string currentPassword, string newPassword);
    Task ForgotPasswordAsync(string email);
    Task ResetPasswordAsync(string rawToken, string newPassword);
    Task<(string InviteLink, DateTime ExpiresAt)> InviteAgentAsync(Guid adminId, Guid targetId);
    Task RedeemInviteAsync(string rawToken, string newPassword);
    Task<(string Token, DateTime ExpiresAt)> CreateImpersonateTokenAsync(Guid adminId, Guid targetId);
    Task<TokenPair> RedeemImpersonateTokenAsync(string rawToken, string? ipAddress, string? userAgent);
}
