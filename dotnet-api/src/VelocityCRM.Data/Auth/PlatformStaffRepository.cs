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

    private const string LogAccessSql = """
        INSERT INTO platform.staff_access_log (staff_id, target_org_id, action, reason, ip_address)
        VALUES (@StaffId, @TargetOrgId, @Action, @Reason, @IpAddress)
        """;

    public async Task<PlatformStaff?> FindByAppUserIdAsync(Guid appUserId)
    {
        using var conn = db.Create();
        return await conn.QuerySingleOrDefaultAsync<PlatformStaff>(
            FindByAppUserIdSql,
            new { AppUserId = appUserId });
    }

    public async Task LogAccessAsync(Guid staffId, Guid? targetOrgId, string action, string? reason, string? ipAddress)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(LogAccessSql,
            new { StaffId = staffId, TargetOrgId = targetOrgId, Action = action, Reason = reason, IpAddress = ipAddress });
    }
}
