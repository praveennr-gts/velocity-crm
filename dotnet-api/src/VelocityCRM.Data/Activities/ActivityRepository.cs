using Dapper;
using VelocityCRM.Core.Activities;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Activities;

public class ActivityRepository(DbConnectionFactory factory) : IActivityRepository
{
    private static class Sql
    {
        internal const string List = """
            SELECT * FROM activities
            WHERE  org_id    = @OrgId
              AND  agent_id  = @AgentId
              AND  deleted_at IS NULL
              AND  (@ContactId  IS NULL OR contact_id   = @ContactId)
              AND  (@Type       IS NULL OR type         = @Type)
              AND  (@Status     IS NULL OR status       = @Status)
              AND  (@From       IS NULL OR d            >= @From::date)
              AND  (@To         IS NULL OR d            <= @To::date)
              AND  (@ExternalId IS NULL OR external_id  = @ExternalId)
              AND  (@Direction  IS NULL OR direction    = @Direction)
            ORDER BY d DESC, dt DESC NULLS LAST
            LIMIT @Limit OFFSET @Offset
            """;

        internal const string Get = """
            SELECT * FROM activities
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            """;

        internal const string Create = """
            INSERT INTO activities
              (id, org_id, agent_id, contact_id, person_id,
               type, subtype, status, d, dt, duration_minutes,
               subject, message, location, source, direction,
               external_id, external_etag)
            VALUES
              (@Id, @OrgId, @AgentId, @ContactId, @PersonId,
               @Type, @Subtype, @Status, @D, @Dt, @DurationMinutes,
               @Subject, @Message, @Location, @Source, @Direction,
               @ExternalId, @ExternalEtag)
            RETURNING *
            """;

        internal const string Update = """
            UPDATE activities SET
              contact_id       = @ContactId,
              person_id        = @PersonId,
              type             = @Type,
              subtype          = @Subtype,
              status           = @Status,
              d                = @D,
              dt               = @Dt,
              duration_minutes = @DurationMinutes,
              subject          = @Subject,
              message          = @Message,
              location         = @Location,
              source           = @Source,
              direction        = @Direction,
              external_id      = @ExternalId,
              external_etag    = @ExternalEtag,
              updated_at       = NOW()
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            RETURNING *
            """;

        internal const string Delete = """
            UPDATE activities SET deleted_at = NOW()
            WHERE  id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NULL
            """;
    }

    public async Task<IEnumerable<Activity>> ListAsync(Guid orgId, Guid agentId, ActivityListFilter f)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<Activity>(Sql.List, new
        {
            OrgId      = orgId,
            AgentId    = agentId,
            ContactId  = f.ContactId,
            Type       = f.Type,
            Status     = f.Status,
            From       = f.From,
            To         = f.To,
            ExternalId = f.ExternalId,
            Direction  = f.Direction,
            Limit      = f.Limit,
            Offset     = f.Offset,
        });
    }

    public async Task<Activity?> GetAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Activity>(Sql.Get,
            new { Id = id, OrgId = orgId, AgentId = agentId });
    }

    public async Task<Activity> CreateAsync(Activity a)
    {
        if (a.Id == Guid.Empty) a.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<Activity>(Sql.Create, a);
    }

    public async Task<Activity?> UpdateAsync(Activity a)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Activity>(Sql.Update, a);
    }

    public async Task<bool> DeleteAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        var rows = await conn.ExecuteAsync(Sql.Delete,
            new { Id = id, OrgId = orgId, AgentId = agentId });
        return rows > 0;
    }
}
