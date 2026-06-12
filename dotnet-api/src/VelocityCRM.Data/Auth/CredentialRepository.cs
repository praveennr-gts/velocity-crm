using Dapper;
using VelocityCRM.Core.Auth;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Auth;

public class CredentialRepository(DbConnectionFactory db) : ICredentialRepository
{
    private static class Sql
    {
        private const string SelectJoin = """
            SELECT
                c.id,           c.agent_id,     c.email,        c.password_hash,
                c.email_verified, c.active,     c.created_at,   c.updated_at,
                a.id,           a.org_id,       a.external_id,
                a.first_name,   a.last_name,    a.email,
                a.record_type,  a.crm_enabled,  a.authorize_login_as,
                a.role_id,      a.role_name,
                a.id_website,   a.id_account_group,
                a.created_at,   a.deleted_at
            FROM auth.credentials c
            JOIN public.agents a ON a.id = c.agent_id
            """;

        internal static string FindByEmail   => $"{SelectJoin} WHERE lower(c.email) = lower(@Email) AND a.deleted_at IS NULL";
        internal static string FindByAgentId => $"{SelectJoin} WHERE c.agent_id = @AgentId AND a.deleted_at IS NULL";

        internal const string Create = """
            INSERT INTO auth.credentials (agent_id, email, password_hash)
            VALUES (@AgentId, @Email, @PasswordHash)
            ON CONFLICT (agent_id) DO NOTHING
            """;

        internal const string UpdatePasswordHash = """
            UPDATE auth.credentials
               SET password_hash = @Hash, updated_at = now()
             WHERE agent_id = @AgentId
            """;

        internal const string Activate = """
            UPDATE auth.credentials
               SET password_hash = @Hash, active = true, email_verified = true, updated_at = now()
             WHERE agent_id = @AgentId
            """;

        internal const string SetActive = """
            UPDATE auth.credentials
               SET active = @Active, updated_at = now()
             WHERE agent_id = @AgentId
            """;
    }

    public async Task<(Credential? Credential, Agent? Agent)> FindByEmailAsync(string email)
    {
        using var conn = db.Create();
        var result = await conn.QueryAsync<Credential, Agent, (Credential, Agent)>(
            Sql.FindByEmail,
            (cred, agent) => (cred, agent),
            new { Email = email },
            splitOn: "id");

        var row = result.FirstOrDefault();
        return row == default ? (null, null) : (row.Item1, row.Item2);
    }

    public async Task<(Credential? Credential, Agent? Agent)> FindByAgentIdAsync(Guid agentId)
    {
        using var conn = db.Create();
        var result = await conn.QueryAsync<Credential, Agent, (Credential, Agent)>(
            Sql.FindByAgentId,
            (cred, agent) => (cred, agent),
            new { AgentId = agentId },
            splitOn: "id");

        var row = result.FirstOrDefault();
        return row == default ? (null, null) : (row.Item1, row.Item2);
    }

    public async Task CreateAsync(Guid agentId, string email, string passwordHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.Create,
            new { AgentId = agentId, Email = email, PasswordHash = passwordHash });
    }

    public async Task UpdatePasswordHashAsync(Guid agentId, string newPasswordHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.UpdatePasswordHash,
            new { AgentId = agentId, Hash = newPasswordHash });
    }

    public async Task ActivateAsync(Guid agentId, string passwordHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.Activate,
            new { AgentId = agentId, Hash = passwordHash });
    }

    public async Task SetActiveAsync(Guid agentId, bool active)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.SetActive,
            new { AgentId = agentId, Active = active });
    }
}
