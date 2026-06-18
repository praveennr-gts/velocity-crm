using Dapper;
using VelocityCRM.Core.Auth;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Auth;

public class PlatformStaffRepository(DbConnectionFactory db) : IPlatformStaffRepository
{
    private const string FindByAppUserIdSql = """
        SELECT id, app_user_id, platform_role, can_impersonate
        FROM   platform.staff
        WHERE  app_user_id = @AppUserId
          AND  is_active   = true
        """;

    public async Task<PlatformStaff?> FindByAppUserIdAsync(Guid appUserId)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<PlatformStaff>(
            FindByAppUserIdSql,
            new { AppUserId = appUserId });
    }
}
