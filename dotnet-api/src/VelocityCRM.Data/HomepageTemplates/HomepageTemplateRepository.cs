using Dapper;
using VelocityCRM.Core.HomepageTemplates;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.HomepageTemplates;

public class HomepageTemplateRepository(DbConnectionFactory db) : IHomepageTemplateRepository
{
    private const string SelectCols = """
        id, website_type, org_id, app_user_id, title, category_id,
        primary_color, secondary_color, tertiary_color, accent_color,
        primary_font, secondary_font, sections::text AS sections,
        preview_image, is_user_theme, is_active, is_deleted,
        created_at, updated_at, activated_at
        """;

    private const string ScopeWhere = """
        website_type = @WebsiteType
        AND is_deleted = false
        AND (@OrgId    ::uuid IS NULL OR org_id      = @OrgId::uuid)
        AND (@AppUserId::uuid IS NULL OR app_user_id = @AppUserId::uuid)
        """;

    public async Task<IEnumerable<HomepageTemplateDto>> ListAsync(
        Guid? orgId, Guid? appUserId, string websiteType)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<HomepageTemplateDto>($"""
            SELECT {SelectCols}
            FROM   website_studio.homepage_templates
            WHERE  {ScopeWhere}
            ORDER  BY created_at DESC
            """, new { WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });
    }

    public async Task<HomepageTemplateDto?> GetByIdAsync(
        Guid id, Guid? orgId, Guid? appUserId, string websiteType)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<HomepageTemplateDto>($"""
            SELECT {SelectCols}
            FROM   website_studio.homepage_templates
            WHERE  id = @Id AND {ScopeWhere}
            """, new { Id = id, WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });
    }

    public async Task<HomepageTemplateDto?> GetActiveAsync(
        Guid? orgId, Guid? appUserId, string websiteType)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<HomepageTemplateDto>($"""
            SELECT {SelectCols}
            FROM   website_studio.homepage_templates
            WHERE  is_active = true AND {ScopeWhere}
            LIMIT  1
            """, new { WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });
    }

    public async Task<Guid> CreateAsync(
        Guid? orgId, Guid? appUserId, string websiteType, SaveHomepageTemplateRequest req)
    {
        using var conn = db.Create();
        var id = await conn.QuerySingleAsync<Guid>("""
            INSERT INTO website_studio.homepage_templates
                (website_type, org_id, app_user_id, title, category_id,
                 primary_color, secondary_color, tertiary_color, accent_color,
                 primary_font, secondary_font, sections, preview_image, is_user_theme)
            VALUES
                (@WebsiteType, @OrgId, @AppUserId, @Title, @CategoryId,
                 @PrimaryColor, @SecondaryColor, @TertiaryColor, @AccentColor,
                 @PrimaryFont, @SecondaryFont, @Sections::jsonb, @PreviewImage, @IsUserTheme)
            RETURNING id
            """, new
        {
            WebsiteType    = websiteType,
            OrgId          = orgId,
            AppUserId      = appUserId,
            req.Title,
            req.CategoryId,
            req.PrimaryColor,
            req.SecondaryColor,
            req.TertiaryColor,
            req.AccentColor,
            req.PrimaryFont,
            req.SecondaryFont,
            req.Sections,
            req.PreviewImage,
            IsUserTheme    = req.IsUserTheme ?? true
        });

        await WriteChangeLogAsync(conn, websiteType, orgId, appUserId);
        return id;
    }

    public async Task<bool> UpdateAsync(
        Guid id, Guid? orgId, Guid? appUserId, string websiteType, SaveHomepageTemplateRequest req)
    {
        using var conn = db.Create();
        var rows = await conn.ExecuteAsync($"""
            UPDATE website_studio.homepage_templates
            SET    title          = COALESCE(@Title,         title),
                   category_id   = COALESCE(@CategoryId,    category_id),
                   primary_color = COALESCE(@PrimaryColor,  primary_color),
                   secondary_color = COALESCE(@SecondaryColor, secondary_color),
                   tertiary_color  = COALESCE(@TertiaryColor,  tertiary_color),
                   accent_color    = COALESCE(@AccentColor,    accent_color),
                   primary_font    = COALESCE(@PrimaryFont,    primary_font),
                   secondary_font  = COALESCE(@SecondaryFont,  secondary_font),
                   sections        = COALESCE(@Sections::jsonb, sections),
                   preview_image   = COALESCE(@PreviewImage,   preview_image),
                   is_user_theme   = COALESCE(@IsUserTheme,    is_user_theme),
                   updated_at      = now()
            WHERE  id = @Id AND {ScopeWhere}
            """, new
        {
            Id             = id,
            WebsiteType    = websiteType,
            OrgId          = orgId?.ToString(),
            AppUserId      = appUserId?.ToString(),
            req.Title,
            req.CategoryId,
            req.PrimaryColor,
            req.SecondaryColor,
            req.TertiaryColor,
            req.AccentColor,
            req.PrimaryFont,
            req.SecondaryFont,
            req.Sections,
            req.PreviewImage,
            req.IsUserTheme
        });

        if (rows > 0) await WriteChangeLogAsync(conn, websiteType, orgId, appUserId);
        return rows > 0;
    }

    public async Task<bool> ActivateAsync(
        Guid id, Guid? orgId, Guid? appUserId, string websiteType)
    {
        using var conn = db.Create();

        // Deactivate all, then activate the target — both scoped to the same owner
        await conn.ExecuteAsync($"""
            UPDATE website_studio.homepage_templates
            SET    is_active  = false,
                   updated_at = now()
            WHERE  {ScopeWhere} AND is_active = true
            """, new { WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });

        var rows = await conn.ExecuteAsync($"""
            UPDATE website_studio.homepage_templates
            SET    is_active    = true,
                   activated_at = now(),
                   updated_at   = now()
            WHERE  id = @Id AND {ScopeWhere}
            """, new { Id = id, WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });

        if (rows > 0) await WriteChangeLogAsync(conn, websiteType, orgId, appUserId);
        return rows > 0;
    }

    public async Task<bool> DeleteAsync(
        Guid id, Guid? orgId, Guid? appUserId, string websiteType)
    {
        using var conn = db.Create();
        var rows = await conn.ExecuteAsync($"""
            UPDATE website_studio.homepage_templates
            SET    is_deleted = true,
                   updated_at = now()
            WHERE  id = @Id AND {ScopeWhere}
            """, new { Id = id, WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });

        if (rows > 0) await WriteChangeLogAsync(conn, websiteType, orgId, appUserId);
        return rows > 0;
    }

    private static async Task WriteChangeLogAsync(
        System.Data.IDbConnection conn, string websiteType, Guid? orgId, Guid? appUserId)
    {
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, app_user_id, is_published)
            VALUES (@WebsiteType, @OrgId, @AppUserId, false)
            """, new { WebsiteType = websiteType, OrgId = orgId, AppUserId = appUserId });
    }
}
