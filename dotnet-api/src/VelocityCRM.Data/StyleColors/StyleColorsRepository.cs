using Dapper;
using System.Data;
using VelocityCRM.Core.StyleColors;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.StyleColors;

public class StyleColorsRepository(DbConnectionFactory db) : IStyleColorsRepository
{
    // ── Style settings ────────────────────────────────────────────────────────────

    public async Task<StyleSettingsDto?> GetStyleSettingsAsync(Guid? orgId, Guid? appUserId, string websiteType)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<StyleSettingsDto>("""
            SELECT color_set          AS ColorSet,
                   primary_color      AS PrimaryColor,
                   secondary_color    AS SecondaryColor,
                   background_accent  AS BackgroundAccent,
                   section_title      AS SectionTitle,
                   header_text        AS HeaderText,
                   header_background  AS HeaderBackground,
                   fonts              AS Fonts
            FROM   website_studio.style_settings
            WHERE  website_type = @WebsiteType::website_studio.website_type
              AND  (@OrgId::uuid      IS NULL OR org_id      = @OrgId::uuid)
              AND  (@AppUserId::uuid  IS NULL OR app_user_id = @AppUserId::uuid)
            """,
            new { WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });
    }

    public async Task SaveStyleSettingsAsync(Guid? orgId, Guid? appUserId, string websiteType, SaveStyleSettingsRequest req)
    {
        using var conn = db.Create();

        if (websiteType == "agent")
        {
            await conn.ExecuteAsync("""
                INSERT INTO website_studio.style_settings
                    (website_type, org_id, app_user_id, color_set, fonts,
                     primary_color, secondary_color, background_accent,
                     section_title, header_text, header_background)
                VALUES
                    ('agent', @OrgId::uuid, @AppUserId::uuid, @ColorSet, @Fonts,
                     @PrimaryColor, @SecondaryColor, @BackgroundAccent,
                     @SectionTitle, @HeaderText, @HeaderBackground)
                ON CONFLICT (app_user_id) DO UPDATE SET
                    color_set         = EXCLUDED.color_set,
                    fonts             = EXCLUDED.fonts,
                    primary_color     = EXCLUDED.primary_color,
                    secondary_color   = EXCLUDED.secondary_color,
                    background_accent = EXCLUDED.background_accent,
                    section_title     = EXCLUDED.section_title,
                    header_text       = EXCLUDED.header_text,
                    header_background = EXCLUDED.header_background,
                    updated_at        = now()
                """,
                new
                {
                    OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString(),
                    req.ColorSet, req.Fonts, req.PrimaryColor, req.SecondaryColor,
                    req.BackgroundAccent, req.SectionTitle, req.HeaderText, req.HeaderBackground
                });
        }
        else
        {
            await conn.ExecuteAsync("""
                INSERT INTO website_studio.style_settings
                    (website_type, org_id, color_set, fonts,
                     primary_color, secondary_color, background_accent,
                     section_title, header_text, header_background)
                VALUES
                    ('broker', @OrgId::uuid, @ColorSet, @Fonts,
                     @PrimaryColor, @SecondaryColor, @BackgroundAccent,
                     @SectionTitle, @HeaderText, @HeaderBackground)
                ON CONFLICT (org_id) DO UPDATE SET
                    color_set         = EXCLUDED.color_set,
                    fonts             = EXCLUDED.fonts,
                    primary_color     = EXCLUDED.primary_color,
                    secondary_color   = EXCLUDED.secondary_color,
                    background_accent = EXCLUDED.background_accent,
                    section_title     = EXCLUDED.section_title,
                    header_text       = EXCLUDED.header_text,
                    header_background = EXCLUDED.header_background,
                    updated_at        = now()
                """,
                new
                {
                    OrgId = orgId?.ToString(),
                    req.ColorSet, req.Fonts, req.PrimaryColor, req.SecondaryColor,
                    req.BackgroundAccent, req.SectionTitle, req.HeaderText, req.HeaderBackground
                });
        }

        await WriteChangeLogAsync(conn, orgId, appUserId, websiteType);
    }

    // ── Global catalog lookups ────────────────────────────────────────────────────

    public async Task<IEnumerable<StyleFontDto>> GetFontsAsync(string websiteType, Guid? orgId)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<StyleFontDto>("""
            SELECT name AS Name, url AS Url, font_type AS FontType
            FROM   website_studio.fonts
            WHERE  website_type = @WebsiteType::website_studio.website_type
              AND  (org_id IS NULL OR org_id = @OrgId::uuid)
            ORDER  BY name
            """,
            new { WebsiteType = websiteType, OrgId = orgId?.ToString() });
    }

    public async Task<IEnumerable<ColorCollectionDto>> GetColorCollectionsAsync(string websiteType)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<ColorCollectionDto>("""
            SELECT id AS Id, name AS Name
            FROM   website_studio.color_collections
            WHERE  website_type = @WebsiteType::website_studio.website_type
              AND  org_id IS NULL
            ORDER  BY name
            """,
            new { WebsiteType = websiteType });
    }

    public async Task<IEnumerable<HeaderStyleDto>> GetHeaderStylesAsync(string websiteType)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<HeaderStyleDto>("""
            SELECT id AS Id, name AS Name
            FROM   website_studio.header_styles
            WHERE  website_type = @WebsiteType::website_studio.website_type
            ORDER  BY name
            """,
            new { WebsiteType = websiteType });
    }

    public async Task<IEnumerable<PresetColorDto>> GetPresetColorsAsync(string websiteType)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<PresetColorDto>("""
            SELECT color_collection_id AS ColorCollectionId,
                   header_style_id     AS HeaderStyleId,
                   color_set::text     AS ColorSet,
                   is_top_pick         AS IsTopPick
            FROM   website_studio.preset_colors
            WHERE  website_type = @WebsiteType::website_studio.website_type
            ORDER  BY color_collection_id, header_style_id
            """,
            new { WebsiteType = websiteType });
    }

    // ── Style section JSON blob ────────────────────────────────────────────────────

    public async Task<StyleSectionDto?> GetStyleSectionAsync(Guid? orgId, Guid? appUserId, string websiteType)
    {
        using var conn = db.Create();
        string? json;

        if (websiteType == "agent")
        {
            // Agent three-tier: agent-specific row → global default (app_user_id IS NULL)
            json = await conn.ExecuteScalarAsync<string?>("""
                SELECT style_section::text
                FROM   website_studio.style_sections
                WHERE  website_type = 'agent'
                  AND  (app_user_id = @AppUserId::uuid OR app_user_id IS NULL)
                ORDER  BY (app_user_id IS NULL) ASC
                LIMIT  1
                """,
                new { AppUserId = appUserId?.ToString() });
        }
        else
        {
            json = await conn.ExecuteScalarAsync<string?>("""
                SELECT style_section::text
                FROM   website_studio.style_sections
                WHERE  website_type = 'broker' AND org_id = @OrgId::uuid
                """,
                new { OrgId = orgId?.ToString() });
        }

        return json is null ? null : new StyleSectionDto(json);
    }

    public async Task SaveStyleSectionAsync(Guid? orgId, Guid? appUserId, string websiteType, string? json)
    {
        using var conn = db.Create();

        if (websiteType == "agent")
        {
            await conn.ExecuteAsync("""
                INSERT INTO website_studio.style_sections (website_type, app_user_id, style_section)
                VALUES ('agent', @AppUserId::uuid, @Json::jsonb)
                ON CONFLICT (app_user_id) DO UPDATE SET
                    style_section = EXCLUDED.style_section,
                    updated_at    = now()
                """,
                new { AppUserId = appUserId?.ToString(), Json = json });
        }
        else
        {
            await conn.ExecuteAsync("""
                INSERT INTO website_studio.style_sections (website_type, org_id, style_section)
                VALUES ('broker', @OrgId::uuid, @Json::jsonb)
                ON CONFLICT (org_id) DO UPDATE SET
                    style_section = EXCLUDED.style_section,
                    updated_at    = now()
                """,
                new { OrgId = orgId?.ToString(), Json = json });
        }

        await WriteChangeLogAsync(conn, orgId, appUserId, websiteType);
    }

    // ── Footer text (broker only) ─────────────────────────────────────────────────

    public async Task<FooterTextDto?> GetFooterTextAsync(Guid orgId)
    {
        using var conn = db.Create();
        var text = await conn.ExecuteScalarAsync<string?>("""
            SELECT footer_text
            FROM   website_studio.broker_footer
            WHERE  org_id = @OrgId::uuid
            """,
            new { OrgId = orgId.ToString() });
        return text is null ? null : new FooterTextDto(text);
    }

    public async Task SaveFooterTextAsync(Guid orgId, string? text)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.broker_footer (org_id, footer_text)
            VALUES (@OrgId::uuid, @Text)
            ON CONFLICT (org_id) DO UPDATE SET
                footer_text = EXCLUDED.footer_text,
                updated_at  = now()
            """,
            new { OrgId = orgId.ToString(), Text = text });
        await WriteChangeLogAsync(conn, orgId, null, "broker");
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
