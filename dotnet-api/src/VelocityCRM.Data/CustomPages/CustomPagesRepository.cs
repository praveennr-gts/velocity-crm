using Dapper;
using VelocityCRM.Core.CustomPages;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.CustomPages;

public class CustomPagesRepository(DbConnectionFactory db) : ICustomPagesRepository
{
    private const string SelectColumns = """
        id          AS Id,
        title       AS Title,
        content     AS Content,
        is_enabled  AS IsEnabled,
        preview_url AS PreviewUrl,
        meta::text  AS Meta,
        slug        AS Slug,
        updated_at  AS UpdatedAt
        """;

    public async Task<IEnumerable<CustomPageDto>> GetCustomPagesAsync(Guid orgId)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<CustomPageDto>($"""
            SELECT {SelectColumns}
            FROM   website_studio.custom_pages
            WHERE  org_id = @OrgId AND website_type = 'broker'
            ORDER  BY sort_order NULLS LAST, created_at
            """, new { OrgId = orgId });
    }

    public async Task<CustomPageDto?> GetCustomPageByIdAsync(Guid orgId, Guid id)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<CustomPageDto>($"""
            SELECT {SelectColumns}
            FROM   website_studio.custom_pages
            WHERE  org_id = @OrgId AND id = @Id AND website_type = 'broker'
            """, new { OrgId = orgId, Id = id });
    }

    public async Task<Guid> CreateCustomPageAsync(Guid orgId, SaveCustomPageRequest req)
    {
        using var conn = db.Create();
        var newId = await conn.ExecuteScalarAsync<Guid>("""
            INSERT INTO website_studio.custom_pages
                (org_id, website_type, title, content, is_enabled, preview_url)
            VALUES
                (@OrgId, 'broker', @Title, @Content, @IsEnabled, @PreviewUrl)
            RETURNING id
            """, new { OrgId = orgId, req.Title, req.Content, req.IsEnabled, req.PreviewUrl });

        await WriteChangeLogAsync(conn, orgId, "custom_pages", "created");
        return newId;
    }

    public async Task UpdateCustomPageAsync(Guid orgId, Guid id, SaveCustomPageRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.custom_pages
            SET    title       = @Title,
                   content     = @Content,
                   is_enabled  = @IsEnabled,
                   preview_url = @PreviewUrl
            WHERE  org_id = @OrgId AND id = @Id AND website_type = 'broker'
            """, new { OrgId = orgId, Id = id, req.Title, req.Content, req.IsEnabled, req.PreviewUrl });

        await WriteChangeLogAsync(conn, orgId, "custom_pages", "updated");
    }

    public async Task DeleteCustomPageAsync(Guid orgId, Guid id)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM website_studio.custom_pages
            WHERE  org_id = @OrgId AND id = @Id AND website_type = 'broker'
            """, new { OrgId = orgId, Id = id });

        await WriteChangeLogAsync(conn, orgId, "custom_pages", "deleted");
    }

    public async Task SaveCustomPageMetaAsync(Guid orgId, Guid id, string? meta)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.custom_pages
            SET    meta = @Meta::jsonb
            WHERE  org_id = @OrgId AND id = @Id AND website_type = 'broker'
            """, new { OrgId = orgId, Id = id, Meta = meta });

        await WriteChangeLogAsync(conn, orgId, "custom_pages", "meta_updated");
    }

    private static async Task WriteChangeLogAsync(
        System.Data.IDbConnection conn,
        Guid orgId, string section, string action)
    {
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log
                (org_id, section, action)
            VALUES
                (@OrgId, @Section, @Action)
            """, new { OrgId = orgId, Section = section, Action = action });
    }
}
