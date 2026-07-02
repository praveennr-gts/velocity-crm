using Dapper;
using Npgsql;
using VelocityCRM.Core.Users;

namespace VelocityCRM.Data.Users;

public class UserContextRepository(string connectionString) : IUserContextRepository
{
    // Resolves app_user.id → app_users.id (profile mirror) — NULL for legacy users with no credentials bridge.
    private const string ResolveProfileId = """
        SELECT c.user_id
        FROM auth.credentials c
        JOIN public.app_user a ON a.id = c.app_user_id
        WHERE c.app_user_id = @UserId AND a.org_id = @OrgId AND a.deleted_at IS NULL
        """;

    private static class Sql
    {
        public const string List = """
            SELECT ctx.id, ctx.name, ctx.user_type, ctx.is_default, ctx.is_active,
                   ctx.id_website, ctx.id_account_group, ctx.id_account,
                   ctx.id_agent, ctx.account_hierarchy, ctx.created_at, ctx.updated_at
            FROM public.app_user_contexts ctx
            WHERE ctx.app_user_id = @ProfileId
            ORDER BY ctx.is_default DESC, ctx.created_at
            """;

        public const string Add = """
            INSERT INTO public.app_user_contexts
                (app_user_id, name, user_type, is_default, is_active,
                 id_website, id_account_group, id_account, id_agent, account_hierarchy)
            VALUES
                (@ProfileId, @Name, @UserType, false, true,
                 @IdWebsite, @IdAccountGroup, @IdAccount, @IdAgent, @AccountHierarchy)
            RETURNING id
            """;

        public const string CountAndCheckDefault = """
            SELECT COUNT(*)::int                                         AS total,
                   SUM(CASE WHEN id = @ContextId AND is_default THEN 1 ELSE 0 END)::int AS is_active_target
            FROM public.app_user_contexts
            WHERE app_user_id = @ProfileId
            """;

        public const string Remove = """
            DELETE FROM public.app_user_contexts
            WHERE id = @ContextId AND app_user_id = @ProfileId
            """;

        public const string Activate = """
            UPDATE public.app_user_contexts
            SET is_default = (id = @ContextId), updated_at = now()
            WHERE app_user_id = @ProfileId
              AND EXISTS (
                  SELECT 1 FROM public.app_user_contexts
                  WHERE id = @ContextId AND app_user_id = @ProfileId
              )
            """;
    }

    public async Task<IEnumerable<UserContext>> ListAsync(Guid orgId, Guid userId)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        var profileId = await conn.QuerySingleOrDefaultAsync<Guid?>(ResolveProfileId, new { UserId = userId, OrgId = orgId });
        if (profileId is null) return [];

        return await conn.QueryAsync<UserContext>(Sql.List, new { ProfileId = profileId });
    }

    public async Task<Guid?> AddAsync(Guid orgId, Guid userId, AddContextRequest req)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        var profileId = await conn.QuerySingleOrDefaultAsync<Guid?>(ResolveProfileId, new { UserId = userId, OrgId = orgId });
        if (profileId is null) return null;

        return await conn.QuerySingleAsync<Guid>(Sql.Add, new
        {
            ProfileId      = profileId,
            req.Name,
            UserType       = req.UserType,
            IdWebsite      = req.IdWebsite,
            IdAccountGroup = req.IdAccountGroup ?? 0,
            IdAccount      = req.IdAccount ?? 0,
            IdAgent        = req.IdAgent,
            AccountHierarchy = req.AccountHierarchy
        });
    }

    public async Task<(bool found, string? error)> RemoveAsync(Guid orgId, Guid userId, Guid contextId)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        var profileId = await conn.QuerySingleOrDefaultAsync<Guid?>(ResolveProfileId, new { UserId = userId, OrgId = orgId });
        if (profileId is null) return (false, null);

        var check = await conn.QuerySingleAsync<(int total, int isActiveTarget)>(
            Sql.CountAndCheckDefault,
            new { ProfileId = profileId, ContextId = contextId });

        if (check.total == 0 || check.isActiveTarget == 0 && check.total == 0)
            return (false, null); // context doesn't belong to this user

        if (check.isActiveTarget > 0)
            return (true, "Cannot remove the active context. Activate another context first.");

        if (check.total <= 1)
            return (true, "A user must have at least one context.");

        await conn.ExecuteAsync(Sql.Remove, new { ContextId = contextId, ProfileId = profileId });
        return (true, null);
    }

    public async Task<bool> ActivateAsync(Guid orgId, Guid userId, Guid contextId)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        var profileId = await conn.QuerySingleOrDefaultAsync<Guid?>(ResolveProfileId, new { UserId = userId, OrgId = orgId });
        if (profileId is null) return false;

        var rows = await conn.ExecuteAsync(Sql.Activate, new { ContextId = contextId, ProfileId = profileId });
        return rows > 0;
    }
}
