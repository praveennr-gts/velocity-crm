using Dapper;
using VelocityCRM.Core.Interfaces;
using VelocityCRM.Data.Database;

namespace VelocityCRM.Data.Repositories;

public class TokenRepository(DbConnectionFactory db) : ITokenRepository
{
    public async Task StoreRefreshTokenAsync(Guid agentId, Guid orgId, string tokenHash,
        DateTime expiresAt, string? ipAddress, string? userAgent)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO auth.refresh_tokens
                (agent_id, org_id, token_hash, expires_at, ip_address, user_agent)
            VALUES (@AgentId, @OrgId, @TokenHash, @ExpiresAt, @IpAddress, @UserAgent)
            """,
            new { AgentId = agentId, OrgId = orgId, TokenHash = tokenHash,
                  ExpiresAt = expiresAt, IpAddress = ipAddress, UserAgent = userAgent });
    }

    public async Task<(Guid AgentId, Guid OrgId)?> ValidateRefreshTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        var row = await conn.QuerySingleOrDefaultAsync<(Guid, Guid)?>("""
            SELECT agent_id, org_id
              FROM auth.refresh_tokens
             WHERE token_hash = @TokenHash
               AND revoked_at IS NULL
               AND expires_at > now()
            """,
            new { TokenHash = tokenHash });
        return row;
    }

    public async Task RevokeRefreshTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE auth.refresh_tokens
               SET revoked_at = now()
             WHERE token_hash = @TokenHash AND revoked_at IS NULL
            """,
            new { TokenHash = tokenHash });
    }

    public async Task RevokeAllRefreshTokensAsync(Guid agentId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE auth.refresh_tokens
               SET revoked_at = now()
             WHERE agent_id = @AgentId AND revoked_at IS NULL
            """,
            new { AgentId = agentId });
    }

    public async Task StorePasswordResetTokenAsync(Guid agentId, string tokenHash, DateTime expiresAt)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO auth.password_reset_tokens (agent_id, token_hash, expires_at)
            VALUES (@AgentId, @TokenHash, @ExpiresAt)
            """,
            new { AgentId = agentId, TokenHash = tokenHash, ExpiresAt = expiresAt });
    }

    public async Task<Guid?> ValidatePasswordResetTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<Guid?>("""
            SELECT agent_id
              FROM auth.password_reset_tokens
             WHERE token_hash = @TokenHash
               AND used_at IS NULL
               AND expires_at > now()
            """,
            new { TokenHash = tokenHash });
    }

    public async Task MarkPasswordResetTokenUsedAsync(string tokenHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE auth.password_reset_tokens
               SET used_at = now()
             WHERE token_hash = @TokenHash AND used_at IS NULL
            """,
            new { TokenHash = tokenHash });
    }

    public async Task StoreInviteTokenAsync(Guid agentId, string tokenHash, DateTime expiresAt)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO auth.invite_tokens (agent_id, token_hash, expires_at)
            VALUES (@AgentId, @TokenHash, @ExpiresAt)
            """,
            new { AgentId = agentId, TokenHash = tokenHash, ExpiresAt = expiresAt });
    }

    public async Task<Guid?> ValidateInviteTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<Guid?>("""
            SELECT agent_id
              FROM auth.invite_tokens
             WHERE token_hash = @TokenHash
               AND used_at IS NULL
               AND expires_at > now()
            """,
            new { TokenHash = tokenHash });
    }

    public async Task MarkInviteTokenUsedAsync(string tokenHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE auth.invite_tokens
               SET used_at = now()
             WHERE token_hash = @TokenHash AND used_at IS NULL
            """,
            new { TokenHash = tokenHash });
    }

    public async Task StoreImpersonateTokenAsync(Guid targetAgentId, Guid createdBy,
        string tokenHash, DateTime expiresAt)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO auth.impersonate_tokens
                (target_agent_id, created_by, token_hash, expires_at)
            VALUES (@TargetAgentId, @CreatedBy, @TokenHash, @ExpiresAt)
            """,
            new { TargetAgentId = targetAgentId, CreatedBy = createdBy,
                  TokenHash = tokenHash, ExpiresAt = expiresAt });
    }

    public async Task<(Guid TargetAgentId, Guid CreatedBy)?> ValidateImpersonateTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        var row = await conn.QuerySingleOrDefaultAsync<(Guid, Guid)?>("""
            SELECT target_agent_id, created_by
              FROM auth.impersonate_tokens
             WHERE token_hash = @TokenHash
               AND used_at IS NULL
               AND expires_at > now()
            """,
            new { TokenHash = tokenHash });
        return row;
    }

    public async Task MarkImpersonateTokenUsedAsync(string tokenHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE auth.impersonate_tokens
               SET used_at = now()
             WHERE token_hash = @TokenHash AND used_at IS NULL
            """,
            new { TokenHash = tokenHash });
    }
}
