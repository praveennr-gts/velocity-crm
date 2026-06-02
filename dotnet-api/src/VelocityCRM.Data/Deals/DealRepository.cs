using Dapper;
using VelocityCRM.Core.Deals;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Deals;

public class DealRepository(DbConnectionFactory factory) : IDealRepository
{
    private static class Sql
    {
        internal const string List = """
            SELECT * FROM deals
            WHERE  org_id    = @OrgId
              AND  agent_id  = @AgentId
              AND  deleted_at IS NULL
              AND  (@ContactId IS NULL OR contact_id = @ContactId)
              AND  (@Stage     IS NULL OR stage      = @Stage)
            ORDER BY created_at DESC
            LIMIT @Limit OFFSET @Offset
            """;

        internal const string Get = """
            SELECT * FROM deals
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            """;

        internal const string Create = """
            INSERT INTO deals (id, org_id, agent_id, contact_id, title, value, stage, close_date, notes)
            VALUES            (@Id, @OrgId, @AgentId, @ContactId, @Title, @Value, @Stage, @CloseDate, @Notes)
            RETURNING *
            """;

        internal const string Update = """
            UPDATE deals SET
              contact_id = @ContactId,
              title      = @Title,
              value      = @Value,
              stage      = @Stage,
              close_date = @CloseDate,
              notes      = @Notes,
              updated_at = NOW()
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            RETURNING *
            """;

        internal const string Delete = """
            UPDATE deals SET deleted_at = NOW()
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            """;
    }

    public async Task<IEnumerable<Deal>> ListAsync(Guid orgId, Guid agentId, string? contactId, string? stage, int limit, int offset)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<Deal>(Sql.List, new
        {
            OrgId     = orgId,
            AgentId   = agentId,
            ContactId = contactId,
            Stage     = stage,
            Limit     = limit,
            Offset    = offset,
        });
    }

    public async Task<Deal?> GetAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Deal>(Sql.Get,
            new { Id = id, OrgId = orgId, AgentId = agentId });
    }

    public async Task<Deal> CreateAsync(Deal d)
    {
        if (d.Id == Guid.Empty) d.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<Deal>(Sql.Create, d);
    }

    public async Task<Deal?> UpdateAsync(Deal d)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Deal>(Sql.Update, d);
    }

    public async Task<bool> DeleteAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        var rows = await conn.ExecuteAsync(Sql.Delete,
            new { Id = id, OrgId = orgId, AgentId = agentId });
        return rows > 0;
    }
}
