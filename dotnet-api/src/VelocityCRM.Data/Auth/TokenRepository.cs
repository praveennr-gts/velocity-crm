using Dapper;
using VelocityCRM.Core.Auth;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Auth;

public class TokenRepository(DbConnectionFactory db) : ITokenRepository
{
    private static class Sql
    {
        // ── Refresh tokens ────────────────────────────────────────────────────────
        internal const string StoreRefresh = """
            INSERT INTO auth.refresh_tokens
                (app_user_id, org_id, token_hash, expires_at, ip_address, user_agent)
            VALUES (@AppUserId, @OrgId, @TokenHash, @ExpiresAt, @IpAddress, @UserAgent)
            """;

        internal const string ValidateRefresh = """
            SELECT app_user_id, org_id
              FROM auth.refresh_tokens
             WHERE token_hash = @TokenHash
               AND revoked_at IS NULL
               AND expires_at > now()
            """;

        internal const string RevokeRefresh = """
            UPDATE auth.refresh_tokens SET revoked_at = now()
             WHERE token_hash = @TokenHash AND revoked_at IS NULL
            """;

        internal const string RevokeAllRefresh = """
            UPDATE auth.refresh_tokens SET revoked_at = now()
             WHERE app_user_id = @AppUserId AND revoked_at IS NULL
            """;

        // ── Password reset tokens ─────────────────────────────────────────────────
        internal const string StorePasswordReset = """
            INSERT INTO auth.password_reset_tokens (app_user_id, token_hash, expires_at)
            VALUES (@AppUserId, @TokenHash, @ExpiresAt)
            """;

        internal const string ValidatePasswordReset = """
            SELECT app_user_id
              FROM auth.password_reset_tokens
             WHERE token_hash = @TokenHash
               AND used_at IS NULL
               AND expires_at > now()
            """;

        internal const string MarkPasswordResetUsed = """
            UPDATE auth.password_reset_tokens SET used_at = now()
             WHERE token_hash = @TokenHash AND used_at IS NULL
            """;

        // ── Invite tokens ─────────────────────────────────────────────────────────
        internal const string StoreInvite = """
            INSERT INTO auth.invite_tokens (app_user_id, token_hash, expires_at, invited_by, org_id, role, email)
            VALUES (@AppUserId, @TokenHash, @ExpiresAt, @InvitedBy, @OrgId, @Role, @Email)
            """;

        internal const string ValidateInvite = """
            SELECT app_user_id
              FROM auth.invite_tokens
             WHERE token_hash = @TokenHash
               AND used_at IS NULL
               AND expires_at > now()
            """;

        internal const string MarkInviteUsed = """
            UPDATE auth.invite_tokens SET used_at = now()
             WHERE token_hash = @TokenHash AND used_at IS NULL
            """;

        // ── Impersonation tokens ──────────────────────────────────────────────────
        internal const string StoreImpersonate = """
            INSERT INTO auth.impersonate_tokens
                (target_app_user_id, created_by_app_user_id, token_hash, expires_at)
            VALUES (@TargetAppUserId, @CreatedBy, @TokenHash, @ExpiresAt)
            """;

        internal const string ValidateImpersonate = """
            SELECT target_app_user_id, created_by_app_user_id
              FROM auth.impersonate_tokens
             WHERE token_hash = @TokenHash
               AND used_at IS NULL
               AND expires_at > now()
            """;

        internal const string MarkImpersonateUsed = """
            UPDATE auth.impersonate_tokens SET used_at = now()
             WHERE token_hash = @TokenHash AND used_at IS NULL
            """;

        // ── Email verification tokens ─────────────────────────────────────────────
        // Stored as plain text (the token itself is the secret — per migration 0025 design).
        internal const string StoreEmailVerification = """
            INSERT INTO auth.email_verification_tokens (user_id, token, expires_at)
            VALUES (@AppUserId, @Token, @ExpiresAt)
            """;

        internal const string ValidateEmailVerification = """
            SELECT user_id
              FROM auth.email_verification_tokens
             WHERE token = @Token
               AND used_at IS NULL
               AND expires_at > now()
            """;

        internal const string MarkEmailVerificationUsed = """
            UPDATE auth.email_verification_tokens SET used_at = now()
             WHERE token = @Token AND used_at IS NULL
            """;

        internal const string InvalidateEmailVerificationTokens = """
            UPDATE auth.email_verification_tokens SET used_at = now()
             WHERE user_id = @AppUserId AND used_at IS NULL
            """;
    }

    // ── Refresh tokens ────────────────────────────────────────────────────────────

    public async Task StoreRefreshTokenAsync(Guid appUserId, Guid orgId, string tokenHash,
        DateTime expiresAt, string? ipAddress, string? userAgent)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.StoreRefresh,
            new { AppUserId = appUserId, OrgId = orgId, TokenHash = tokenHash,
                  ExpiresAt = expiresAt, IpAddress = ipAddress, UserAgent = userAgent });
    }

    public async Task<(Guid AppUserId, Guid OrgId)?> ValidateRefreshTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<(Guid, Guid)?>(Sql.ValidateRefresh,
            new { TokenHash = tokenHash });
    }

    public async Task RevokeRefreshTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.RevokeRefresh, new { TokenHash = tokenHash });
    }

    public async Task RevokeAllRefreshTokensAsync(Guid appUserId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.RevokeAllRefresh, new { AppUserId = appUserId });
    }

    // ── Password reset tokens ─────────────────────────────────────────────────────

    public async Task StorePasswordResetTokenAsync(Guid appUserId, string tokenHash, DateTime expiresAt)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.StorePasswordReset,
            new { AppUserId = appUserId, TokenHash = tokenHash, ExpiresAt = expiresAt });
    }

    public async Task<Guid?> ValidatePasswordResetTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<Guid?>(Sql.ValidatePasswordReset,
            new { TokenHash = tokenHash });
    }

    public async Task MarkPasswordResetTokenUsedAsync(string tokenHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.MarkPasswordResetUsed, new { TokenHash = tokenHash });
    }

    // ── Invite tokens ─────────────────────────────────────────────────────────────

    public async Task StoreInviteTokenAsync(Guid appUserId, string tokenHash, DateTime expiresAt,
        Guid? invitedBy, Guid? orgId, string? role, string? email)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.StoreInvite,
            new { AppUserId = appUserId, TokenHash = tokenHash, ExpiresAt = expiresAt,
                  InvitedBy = invitedBy, OrgId = orgId, Role = role, Email = email });
    }

    public async Task<Guid?> ValidateInviteTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<Guid?>(Sql.ValidateInvite,
            new { TokenHash = tokenHash });
    }

    public async Task MarkInviteTokenUsedAsync(string tokenHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.MarkInviteUsed, new { TokenHash = tokenHash });
    }

    // ── Impersonation tokens ──────────────────────────────────────────────────────

    public async Task StoreImpersonateTokenAsync(Guid targetAppUserId, Guid createdBy,
        string tokenHash, DateTime expiresAt)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.StoreImpersonate,
            new { TargetAppUserId = targetAppUserId, CreatedBy = createdBy,
                  TokenHash = tokenHash, ExpiresAt = expiresAt });
    }

    public async Task<(Guid TargetAppUserId, Guid CreatedBy)?> ValidateImpersonateTokenAsync(string tokenHash)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<(Guid, Guid)?>(Sql.ValidateImpersonate,
            new { TokenHash = tokenHash });
    }

    public async Task MarkImpersonateTokenUsedAsync(string tokenHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.MarkImpersonateUsed, new { TokenHash = tokenHash });
    }

    // ── Email verification tokens ─────────────────────────────────────────────────

    public async Task StoreEmailVerificationTokenAsync(Guid appUserId, string rawToken, DateTime expiresAt)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.StoreEmailVerification,
            new { AppUserId = appUserId, Token = rawToken, ExpiresAt = expiresAt });
    }

    public async Task<Guid?> ValidateEmailVerificationTokenAsync(string rawToken)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<Guid?>(Sql.ValidateEmailVerification,
            new { Token = rawToken });
    }

    public async Task MarkEmailVerificationTokenUsedAsync(string rawToken)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.MarkEmailVerificationUsed, new { Token = rawToken });
    }

    public async Task InvalidateEmailVerificationTokensAsync(Guid appUserId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.InvalidateEmailVerificationTokens, new { AppUserId = appUserId });
    }
}
