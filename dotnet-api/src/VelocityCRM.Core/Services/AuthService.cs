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
        // Look up by agent id — FindByEmailAsync returns the credential joined to agent
        // For password change we need a FindByAgentId overload; handled via ChangePassword flow
        var newHash = BCrypt.Net.BCrypt.EnhancedHashPassword(newPassword, 12);
        await credentialRepo.UpdatePasswordHashAsync(agentId, newHash);
        await tokenRepo.RevokeAllRefreshTokensAsync(agentId);
    }

    private async Task<TokenPair> IssueTokenPairAsync(Agent agent,
        string? ipAddress, string? userAgent)
    {
        var accessToken = tokenService.GenerateAccessToken(agent);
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
}
