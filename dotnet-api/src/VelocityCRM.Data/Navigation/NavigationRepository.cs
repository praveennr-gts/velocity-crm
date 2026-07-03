using Dapper;
using System.Data;
using VelocityCRM.Core.Navigation;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Navigation;

public class NavigationRepository(DbConnectionFactory db) : INavigationRepository
{
    public async Task<NavigationDto?> GetAsync(Guid? orgId, Guid? appUserId, string websiteType)
    {
        using var conn = db.Create();

        if (websiteType == "agent")
        {
            // Agent: prefer agent-specific row; fall back to global default (app_user_id IS NULL)
            return await conn.QueryFirstOrDefaultAsync<NavigationDto>("""
                SELECT current_pages::text AS CurrentPages,
                       are_service_areas_valid AS AreServiceAreaNodesValid
                FROM   website_studio.navigation
                WHERE  website_type = 'agent'
                  AND (app_user_id = @AppUserId::uuid OR app_user_id IS NULL)
                ORDER  BY (app_user_id IS NULL) ASC
                LIMIT  1
                """, new { AppUserId = appUserId?.ToString() });
        }

        return await conn.QueryFirstOrDefaultAsync<NavigationDto>("""
            SELECT current_pages::text AS CurrentPages,
                   are_service_areas_valid AS AreServiceAreaNodesValid
            FROM   website_studio.navigation
            WHERE  website_type = 'broker'
              AND  org_id = @OrgId::uuid
            """, new { OrgId = orgId?.ToString() });
    }

    public async Task SavePagesAsync(Guid? orgId, Guid? appUserId, string websiteType, string? currentPages)
    {
        using var conn = db.Create();

        if (websiteType == "agent")
        {
            await conn.ExecuteAsync("""
                INSERT INTO website_studio.navigation (website_type, app_user_id, current_pages)
                VALUES ('agent', @AppUserId::uuid, @CurrentPages::jsonb)
                ON CONFLICT (app_user_id) DO UPDATE
                  SET current_pages = EXCLUDED.current_pages,
                      updated_at    = now()
                """, new { AppUserId = appUserId?.ToString(), CurrentPages = currentPages });
        }
        else
        {
            await conn.ExecuteAsync("""
                INSERT INTO website_studio.navigation (website_type, org_id, current_pages)
                VALUES ('broker', @OrgId::uuid, @CurrentPages::jsonb)
                ON CONFLICT (org_id) DO UPDATE
                  SET current_pages = EXCLUDED.current_pages,
                      updated_at    = now()
                """, new { OrgId = orgId?.ToString(), CurrentPages = currentPages });
        }

        await WriteChangeLogAsync(conn, orgId, appUserId, websiteType);
    }

    public async Task SetServiceAreasValidAsync(Guid? orgId, Guid? appUserId, string websiteType, bool valid)
    {
        using var conn = db.Create();

        if (websiteType == "agent")
        {
            await conn.ExecuteAsync("""
                INSERT INTO website_studio.navigation (website_type, app_user_id, are_service_areas_valid)
                VALUES ('agent', @AppUserId::uuid, @Valid)
                ON CONFLICT (app_user_id) DO UPDATE
                  SET are_service_areas_valid = EXCLUDED.are_service_areas_valid,
                      updated_at              = now()
                """, new { AppUserId = appUserId?.ToString(), Valid = valid });
        }
        else
        {
            await conn.ExecuteAsync("""
                INSERT INTO website_studio.navigation (website_type, org_id, are_service_areas_valid)
                VALUES ('broker', @OrgId::uuid, @Valid)
                ON CONFLICT (org_id) DO UPDATE
                  SET are_service_areas_valid = EXCLUDED.are_service_areas_valid,
                      updated_at              = now()
                """, new { OrgId = orgId?.ToString(), Valid = valid });
        }

        await WriteChangeLogAsync(conn, orgId, appUserId, websiteType);
    }

    private static async Task WriteChangeLogAsync(IDbConnection conn, Guid? orgId, Guid? appUserId, string websiteType)
    {
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, app_user_id)
            VALUES (@WebsiteType::website_studio.website_type, @OrgId::uuid, @AppUserId::uuid)
            """,
            new { WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });
    }
}
