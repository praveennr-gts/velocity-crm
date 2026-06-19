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

    /// <summary>
    /// Exchange a valid access token for a fresh token pair that reflects current DB values.
    /// The caller is already authenticated via [Authorize] — this just re-reads the user and re-issues.
    /// Used by the legacy Vite-app token handoff to avoid serving stale claims from old JWTs.
    /// </summary>
    Task<TokenPair> ReissueAsync(Guid appUserId, string? ipAddress, string? userAgent);

    /// <summary>
    /// Self-registration: creates a new solo org + app_user, sends a verification email.
    /// Always returns silently even if the email is already registered (no enumeration).
    /// </summary>
    Task RegisterAsync(string name, string email, string? phone, IReadOnlyList<ServiceAreaItem>? serviceAreas, string password);

    /// <summary>
    /// Consume an email verification token and activate the account.
    /// Throws UnauthorizedAccessException if the token is invalid or expired.
    /// </summary>
    Task VerifyEmailAsync(string rawToken);

    /// <summary>
    /// Re-send the verification email for a pending account.
    /// Always returns silently even if the email is not found or the account is already active (no enumeration).
    /// Invalidates any existing pending tokens before issuing a new one.
    /// </summary>
    Task ResendVerificationAsync(string email);
}
