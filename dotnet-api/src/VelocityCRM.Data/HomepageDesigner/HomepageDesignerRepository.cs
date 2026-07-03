using System.Data;
using Dapper;
using VelocityCRM.Core.HomepageDesigner;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.HomepageDesigner;

public class HomepageDesignerRepository(DbConnectionFactory db) : IHomepageDesignerRepository
{
    // ── Setup Status ──────────────────────────────────────────────────────────

    public async Task<SetupStatusDto> GetSetupStatusAsync(Guid orgId)
    {
        using var conn = db.Create();
        var completed = await conn.ExecuteScalarAsync<bool?>("""
            SELECT is_completed
            FROM   website_studio.broker_setup_status
            WHERE  org_id = @OrgId
            """, new { OrgId = orgId });
        return new SetupStatusDto(completed ?? false);
    }

    public async Task MarkSetupCompletedAsync(Guid orgId, bool isCompleted)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_setup_status (org_id, is_completed, completed_at)
            VALUES (@OrgId, @IsCompleted, CASE WHEN @IsCompleted THEN now() ELSE NULL END)
            ON CONFLICT (org_id) DO UPDATE SET
                is_completed = EXCLUDED.is_completed,
                completed_at = CASE WHEN EXCLUDED.is_completed THEN now() ELSE NULL END
            """, new { OrgId = orgId, IsCompleted = isCompleted });

        await WriteChangeLogAsync(conn, orgId);
    }

    // ── Brokerage Address ─────────────────────────────────────────────────────

    public async Task<BrokerAddressDto?> GetAddressAsync(Guid orgId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<BrokerAddressDto>("""
            SELECT address AS Address,
                   city    AS City,
                   state   AS State,
                   zipcode AS Zipcode
            FROM   website_studio.broker_address
            WHERE  org_id = @OrgId
            """, new { OrgId = orgId });
    }

    public async Task SaveAddressAsync(Guid orgId, SaveBrokerAddressRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_address (org_id, address, city, state, zipcode)
            VALUES (@OrgId, @Address, @City, @State, @Zipcode)
            ON CONFLICT (org_id) DO UPDATE SET
                address = EXCLUDED.address,
                city    = EXCLUDED.city,
                state   = EXCLUDED.state,
                zipcode = EXCLUDED.zipcode
            """, new { OrgId = orgId, req.Address, req.City, req.State, req.Zipcode });

        await WriteChangeLogAsync(conn, orgId);
    }

    // ── Change Log ────────────────────────────────────────────────────────────

    private static async Task WriteChangeLogAsync(IDbConnection conn, Guid orgId)
    {
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, app_user_id)
            VALUES ('broker'::website_studio.website_type, @OrgId::uuid, NULL::uuid)
            """, new { OrgId = orgId.ToString() });
    }
}
