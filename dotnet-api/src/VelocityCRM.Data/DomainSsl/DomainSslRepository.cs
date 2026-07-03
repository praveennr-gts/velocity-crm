using Dapper;
using VelocityCRM.Core.DomainSsl;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.DomainSsl;

public class DomainSslRepository(DbConnectionFactory db) : IDomainSslRepository
{
    // ── Broker domain ─────────────────────────────────────────────────────────────
    // Domain changes intentionally do NOT write to change_log (per schema design).

    public async Task<BrokerDomainDto?> GetBrokerDomainAsync(Guid orgId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<BrokerDomainDto>("""
            SELECT domain_name   AS DomainName,
                   is_own_domain AS IsOwnDomain,
                   is_ssl_enabled AS IsSslEnabled,
                   is_ssl_added   AS IsSslAdded
            FROM   website_studio.broker_domain_settings
            WHERE  org_id = @OrgId
            """, new { OrgId = orgId });
    }

    public async Task SaveBrokerDomainAsync(Guid orgId, SaveBrokerDomainRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_domain_settings
                (org_id, domain_name, is_own_domain)
            VALUES
                (@OrgId, @DomainName, @IsOwnDomain)
            ON CONFLICT (org_id) DO UPDATE SET
                domain_name   = EXCLUDED.domain_name,
                is_own_domain = EXCLUDED.is_own_domain
            """, new { OrgId = orgId, req.DomainName, req.IsOwnDomain });
    }

    // ── Agent domain ──────────────────────────────────────────────────────────────

    public async Task<AgentDomainDto?> GetAgentDomainAsync(Guid appUserId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentDomainDto>("""
            SELECT domain_name    AS DomainName,
                   has_ssl_cert   AS HasSslCert,
                   is_own_domain  AS IsOwnDomain,
                   process_status AS ProcessStatus
            FROM   website_studio.agent_domain_requests
            WHERE  app_user_id = @AppUserId
            ORDER  BY requested_at DESC
            LIMIT  1
            """, new { AppUserId = appUserId });
    }

    public async Task SaveAgentDomainAsync(Guid appUserId, SaveAgentDomainRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.agent_domain_requests
                (app_user_id, domain_name, is_own_domain)
            VALUES
                (@AppUserId, @DomainName, @IsOwnDomain)
            """, new { AppUserId = appUserId, req.DomainName, req.IsOwnDomain });
    }

    // ── SSL status ────────────────────────────────────────────────────────────────

    public async Task<BrokerSslStatusDto?> GetBrokerSslStatusAsync(Guid orgId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<BrokerSslStatusDto>("""
            SELECT domain_name    AS DomainName,
                   process_status::text AS ProcessStatus,
                   requested_at   AS RequestedAt
            FROM   website_studio.broker_ssl_requests
            WHERE  org_id = @OrgId
            ORDER  BY requested_at DESC
            LIMIT  1
            """, new { OrgId = orgId });
    }

    public async Task<AgentSslStatusDto?> GetAgentSslStatusAsync(Guid appUserId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentSslStatusDto>("""
            SELECT domain_name    AS DomainName,
                   process_status AS ProcessStatus,
                   retry_status   AS RetryStatus,
                   created_at     AS CreatedAt,
                   completed_at   AS CompletedAt
            FROM   website_studio.agent_ssl_requests
            WHERE  app_user_id = @AppUserId
            ORDER  BY created_at DESC
            LIMIT  1
            """, new { AppUserId = appUserId });
    }

    // ── Broker SSL certificate flags ──────────────────────────────────────────────

    public async Task SetBrokerSslCertificateAsync(Guid orgId, bool isSslAdded, bool isSslEnabled)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_domain_settings
                (org_id, is_ssl_added, is_ssl_enabled)
            VALUES
                (@OrgId, @IsSslAdded, @IsSslEnabled)
            ON CONFLICT (org_id) DO UPDATE SET
                is_ssl_added   = EXCLUDED.is_ssl_added,
                is_ssl_enabled = EXCLUDED.is_ssl_enabled
            """, new { OrgId = orgId, IsSslAdded = isSslAdded, IsSslEnabled = isSslEnabled });
    }
}
