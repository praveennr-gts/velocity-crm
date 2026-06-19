using Dapper;
using VelocityCRM.Core.Auth;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Auth;

public class PermissionRepository(DbConnectionFactory db) : IPermissionRepository
{
    private const string GetKeysByRoleSql = """
        SELECT p.key
        FROM   public.role_permissions rp
        JOIN   public.permissions      p  ON p.id = rp.permission_id
        WHERE  rp.role = @Role
        ORDER BY p.key
        """;

    public async Task<IReadOnlyList<string>> GetKeysByRoleAsync(string role)
    {
        using var conn = db.Create();
        var keys = await conn.QueryAsync<string>(GetKeysByRoleSql, new { Role = role });
        return keys.AsList();
    }
}
