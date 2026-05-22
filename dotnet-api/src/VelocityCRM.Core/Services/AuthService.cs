using VelocityCRM.Core.Entities;
using VelocityCRM.Core.Interfaces;

namespace VelocityCRM.Core.Services;

public class AuthService(
    ICredentialRepository credentialRepo,
    ITokenRepository tokenRepo,
    ITokenService tokenService,
    AuthOptions options) : IAuthService
{
    public async Task<TokenPair> LoginAsync(string email, string password,
        string? ipAddress, string? userAgent)
    {
        var (credential, agent) = await credentialRepo.FindByEmailAsync(email);

        if (credential is null || agent is null || !credential.Active || agent.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Invalid credentials.");

        if (!BCrypt.Net.BCrypt.EnhancedVerify(password, credential.PasswordHash))
            throw new UnauthorizedAccessException("Invalid credentials.");

        if (!agent.CrmEnabled)
            throw new UnauthorizedAccessException("CRM access is not enabled for this account.");

        return await IssueTokenPairAsync(agent, ipAddress, userAgent);
    }

    public async Task<TokenPair> RefreshAsync(string refreshToken,
        string? ipAddress, string? userAgent)
    {
        var tokenHash = tokenService.HashToken(refreshToken);
        var stored = await tokenRepo.ValidateRefreshTokenAsync(tokenHash);

        if (stored is null)
            throw new UnauthorizedAccessException("Refresh token is invalid or expired.");

        await tokenRepo.RevokeRefreshTokenAsync(tokenHash);

        var (credential, agent) = await credentialRepo.FindByAgentIdAsync(stored.Value.AgentId);

        if (credential is null || agent is null || !credential.Active || agent.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Account is inactive.");

        if (!agent.CrmEnabled)
            throw new UnauthorizedAccessException("CRM access is not enabled for this account.");

        return await IssueTokenPairAsync(agent, ipAddress, userAgent);
    }

    public async Task LogoutAsync(string refreshToken)
    {
        var tokenHash = tokenService.HashToken(refreshToken);
        await tokenRepo.RevokeRefreshTokenAsync(tokenHash);
    }

    public async Task LogoutAllAsync(Guid agentId)
    {
        await tokenRepo.RevokeAllRefreshTokensAsync(agentId);
    }

    public async Task ChangePasswordAsync(Guid agentId, string currentPassword, string newPassword)
    {
        var newHash = BCrypt.Net.BCrypt.EnhancedHashPassword(newPassword, 12);
        await credentialRepo.UpdatePasswordHashAsync(agentId, newHash);
        await tokenRepo.RevokeAllRefreshTokensAsync(agentId);
    }

    public async Task<(string Token, DateTime ExpiresAt)> CreateImpersonateTokenAsync(
        Guid adminAgentId, Guid targetAgentId)
    {
        var (_, admin) = await credentialRepo.FindByAgentIdAsync(adminAgentId);
        if (admin is null || admin.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Admin account not found.");

        // record_type 3 = Admin/Broker; only admins may create impersonation tokens
        if (admin.RecordType < 3)
            throw new UnauthorizedAccessException("Only admin accounts can create impersonation tokens.");

        var (_, target) = await credentialRepo.FindByAgentIdAsync(targetAgentId);
        if (target is null || target.DeletedAt.HasValue)
            throw new KeyNotFoundException("Target agent not found.");

        if (!target.AuthorizeLoginAs)
            throw new UnauthorizedAccessException("This account does not permit impersonation.");

        var rawToken  = tokenService.GenerateOpaqueToken();
        var tokenHash = tokenService.HashToken(rawToken);
        var expiresAt = DateTime.UtcNow.Add(options.ImpersonateTokenLifetime);

        await tokenRepo.StoreImpersonateTokenAsync(targetAgentId, adminAgentId, tokenHash, expiresAt);

        return (rawToken, expiresAt);
    }

    public async Task<TokenPair> RedeemImpersonateTokenAsync(string rawToken,
        string? ipAddress, string? userAgent)
    {
        var tokenHash = tokenService.HashToken(rawToken);
        var stored = await tokenRepo.ValidateImpersonateTokenAsync(tokenHash);

        if (stored is null)
            throw new UnauthorizedAccessException("Impersonation token is invalid or expired.");

        await tokenRepo.MarkImpersonateTokenUsedAsync(tokenHash);

        var (_, target) = await credentialRepo.FindByAgentIdAsync(stored.Value.TargetAgentId);
        if (target is null || target.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Target account is inactive.");

        return await IssueTokenPairAsync(target, ipAddress, userAgent,
            impersonatedBy: stored.Value.CreatedBy);
    }

    private async Task<TokenPair> IssueTokenPairAsync(Agent agent,
        string? ipAddress, string? userAgent, Guid? impersonatedBy = null)
    {
        var accessToken = tokenService.GenerateAccessToken(agent, impersonatedBy);
        var rawRefresh = tokenService.GenerateOpaqueToken();
        var refreshHash = tokenService.HashToken(rawRefresh);
        var refreshExpiry = DateTime.UtcNow.Add(options.RefreshTokenLifetime);

        await tokenRepo.StoreRefreshTokenAsync(
            agent.Id, agent.OrgId, refreshHash, refreshExpiry, ipAddress, userAgent);

        return new TokenPair
        {
            AccessToken = accessToken,
            RefreshToken = rawRefresh,
            AccessTokenExpiresAt = DateTime.UtcNow.Add(options.AccessTokenLifetime),
            RefreshTokenExpiresAt = refreshExpiry
        };
    }
}

public class AuthOptions
{
    public TimeSpan AccessTokenLifetime { get; set; } = TimeSpan.FromMinutes(15);
    public TimeSpan RefreshTokenLifetime { get; set; } = TimeSpan.FromDays(30);
    public TimeSpan ImpersonateTokenLifetime { get; set; } = TimeSpan.FromHours(24);
}
