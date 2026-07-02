using Dapper;
using Npgsql;
using VelocityCRM.Core.Users;

namespace VelocityCRM.Data.Users;

public class UserRepository(string connectionString) : IUserRepository
{
    private static class Sql
    {
        public const string List = """
            SELECT
                a.id, a.org_id, a.first_name, a.last_name, a.email, a.phone,
                a.agent_title, a.profile_image_url, a.role, a.status,
                COALESCE(ctx.user_type, 'agent') AS user_type,
                a.crm_enabled, a.created_at, a.deleted_at
            FROM public.app_user a
            LEFT JOIN auth.credentials c ON c.app_user_id = a.id
            LEFT JOIN public.app_user_contexts ctx
                ON ctx.app_user_id = c.user_id AND ctx.is_default = true
            WHERE a.org_id = @OrgId
              AND a.deleted_at IS NULL
              AND (@Role    IS NULL OR a.role    = @Role)
              AND (@Status  IS NULL OR a.status  = @Status)
              AND (@UserType IS NULL OR COALESCE(ctx.user_type, 'agent') = @UserType)
            ORDER BY a.first_name, a.last_name
            LIMIT @PageSize OFFSET @Offset
            """;

        public const string Get = """
            SELECT
                a.id, a.org_id, a.first_name, a.last_name, a.email, a.phone,
                a.agent_title, a.profile_image_url, a.role, a.status,
                COALESCE(ctx.user_type, 'agent') AS user_type,
                a.crm_enabled, a.created_at, a.deleted_at
            FROM public.app_user a
            LEFT JOIN auth.credentials c ON c.app_user_id = a.id
            LEFT JOIN public.app_user_contexts ctx
                ON ctx.app_user_id = c.user_id AND ctx.is_default = true
            WHERE a.id = @UserId AND a.org_id = @OrgId AND a.deleted_at IS NULL
            """;

        public const string UpdateProfile = """
            UPDATE public.app_user
            SET
                first_name   = COALESCE(@FirstName,  first_name),
                last_name    = COALESCE(@LastName,   last_name),
                phone        = COALESCE(@Phone,      phone),
                agent_title  = COALESCE(@AgentTitle, agent_title),
                updated_at   = now()
            WHERE id = @UserId AND org_id = @OrgId AND deleted_at IS NULL
            """;

        public const string UpdateStatus = """
            UPDATE public.app_user
            SET status = @Status, updated_at = now()
            WHERE id = @UserId AND org_id = @OrgId AND deleted_at IS NULL;

            UPDATE auth.credentials
            SET active = @Active, updated_at = now()
            WHERE app_user_id = @UserId;
            """;

        public const string UpdateRole = """
            UPDATE public.app_user
            SET role = @Role, updated_at = now()
            WHERE id = @UserId AND org_id = @OrgId AND deleted_at IS NULL
            """;
    }

    public async Task<IEnumerable<OrgUser>> ListAsync(
        Guid orgId, string? role, string? status, string? userType, int page, int pageSize)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        return await conn.QueryAsync<OrgUser>(Sql.List, new
        {
            OrgId    = orgId,
            Role     = role,
            Status   = status,
            UserType = userType,
            PageSize = pageSize,
            Offset   = (page - 1) * pageSize
        });
    }

    public async Task<OrgUser?> GetAsync(Guid orgId, Guid userId)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        return await conn.QuerySingleOrDefaultAsync<OrgUser>(Sql.Get, new { UserId = userId, OrgId = orgId });
    }

    public async Task<bool> UpdateProfileAsync(
        Guid orgId, Guid userId, string? firstName, string? lastName, string? phone, string? agentTitle)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        var rows = await conn.ExecuteAsync(Sql.UpdateProfile, new
        {
            UserId     = userId,
            OrgId      = orgId,
            FirstName  = firstName,
            LastName   = lastName,
            Phone      = phone,
            AgentTitle = agentTitle
        });
        return rows > 0;
    }

    public async Task<bool> UpdateStatusAsync(Guid orgId, Guid userId, string status)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        var rows = await conn.ExecuteAsync(Sql.UpdateStatus, new
        {
            UserId = userId,
            OrgId  = orgId,
            Status = status,
            Active = status == "active"
        });
        return rows > 0;
    }

    public async Task<bool> UpdateRoleAsync(Guid orgId, Guid userId, string role)
    {
        await using var conn = new NpgsqlConnection(connectionString);
        var rows = await conn.ExecuteAsync(Sql.UpdateRole, new { UserId = userId, OrgId = orgId, Role = role });
        return rows > 0;
    }
}
