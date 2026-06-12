using Dapper;
using VelocityCRM.Core.Tasks;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Tasks;

public class TaskRepository(DbConnectionFactory factory) : ITaskRepository
{
    private static class Sql
    {
        internal const string List = """
            SELECT * FROM tasks
            WHERE  org_id    = @OrgId
              AND  agent_id  = @AgentId
              AND  deleted_at IS NULL
              AND  (@ContactId IS NULL OR contact_id = @ContactId)
            ORDER BY due_at ASC NULLS LAST, created_at DESC
            LIMIT @Limit OFFSET @Offset
            """;

        internal const string Get = """
            SELECT * FROM tasks
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            """;

        internal const string Create = """
            INSERT INTO tasks (id, org_id, agent_id, contact_id, title, message, due_at, completed_at)
            VALUES            (@Id, @OrgId, @AgentId, @ContactId, @Title, @Message, @DueAt, @CompletedAt)
            RETURNING *
            """;

        internal const string Update = """
            UPDATE tasks SET
              contact_id   = @ContactId,
              title        = @Title,
              message      = @Message,
              due_at       = @DueAt,
              completed_at = @CompletedAt,
              updated_at   = NOW()
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            RETURNING *
            """;

        internal const string Delete = """
            UPDATE tasks SET deleted_at = NOW()
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            """;
    }

    public async Task<IEnumerable<CrmTask>> ListAsync(Guid orgId, Guid agentId, string? contactId, int limit, int offset)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<CrmTask>(Sql.List, new
        {
            OrgId     = orgId,
            AgentId   = agentId,
            ContactId = contactId,
            Limit     = limit,
            Offset    = offset,
        });
    }

    public async Task<CrmTask?> GetAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<CrmTask>(Sql.Get,
            new { Id = id, OrgId = orgId, AgentId = agentId });
    }

    public async Task<CrmTask> CreateAsync(CrmTask t)
    {
        if (t.Id == Guid.Empty) t.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<CrmTask>(Sql.Create, t);
    }

    public async Task<CrmTask?> UpdateAsync(CrmTask t)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<CrmTask>(Sql.Update, t);
    }

    public async Task<bool> DeleteAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        var rows = await conn.ExecuteAsync(Sql.Delete,
            new { Id = id, OrgId = orgId, AgentId = agentId });
        return rows > 0;
    }
}
