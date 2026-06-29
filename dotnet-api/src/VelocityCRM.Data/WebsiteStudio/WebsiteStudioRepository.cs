using Dapper;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.WebsiteStudio;

public class WebsiteStudioRepository(LegacyDbConnectionFactory db) : IWebsiteStudioRepository
{
    // ── Homepage Templates ────────────────────────────────────────────────

    public async Task<IEnumerable<HomepageTemplate>> GetHomepageTemplatesAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<HomepageTemplate>("""
            SELECT TemplateId, IdCategory, Title, PrimaryColor, SecondaryColor,
                   TertiaryColor, AccentColor, PrimaryFont, SecondaryFont,
                   UserTheme, IsCurrentTemplate, PreviewImage, Sections,
                   IdWebsite, IsDeleted, DateCreated, DateUpdated, DateActivated
            FROM   BrokerWebsite_HomePageTemplates
            WHERE  IdWebsite = @idWebsite AND (IsDeleted = 0 OR IsDeleted IS NULL)
            ORDER  BY DateCreated DESC
            """, new { idWebsite });
    }

    public async Task<HomepageTemplate?> GetHomepageTemplateByIdAsync(int idWebsite, int templateId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<HomepageTemplate>("""
            SELECT TemplateId, IdCategory, Title, PrimaryColor, SecondaryColor,
                   TertiaryColor, AccentColor, PrimaryFont, SecondaryFont,
                   UserTheme, IsCurrentTemplate, PreviewImage, Sections,
                   IdWebsite, IsDeleted, DateCreated, DateUpdated, DateActivated
            FROM   BrokerWebsite_HomePageTemplates
            WHERE  IdWebsite = @idWebsite AND TemplateId = @templateId
              AND  (IsDeleted = 0 OR IsDeleted IS NULL)
            """, new { idWebsite, templateId });
    }

    public async Task<int> SaveHomepageTemplateAsync(int idWebsite, SaveHomepageTemplateRequest req, int? templateId = null)
    {
        using var conn = db.Create();

        if (templateId.HasValue)
        {
            await conn.ExecuteAsync("""
                UPDATE BrokerWebsite_HomePageTemplates
                SET    IdCategory    = @IdCategory,
                       Title         = @Title,
                       PrimaryColor  = @PrimaryColor,
                       SecondaryColor = @SecondaryColor,
                       TertiaryColor = @TertiaryColor,
                       AccentColor   = @AccentColor,
                       PrimaryFont   = @PrimaryFont,
                       SecondaryFont = @SecondaryFont,
                       UserTheme     = @UserTheme,
                       PreviewImage  = @PreviewImage,
                       Sections      = @Sections,
                       DateUpdated   = GETDATE()
                WHERE  IdWebsite = @idWebsite AND TemplateId = @templateId
                  AND  (IsDeleted = 0 OR IsDeleted IS NULL)
                """, new
            {
                idWebsite, templateId,
                req.IdCategory, req.Title,
                req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
                req.PrimaryFont, req.SecondaryFont,
                req.UserTheme, req.PreviewImage, req.Sections
            });
            return templateId.Value;
        }

        return await conn.ExecuteScalarAsync<int>("""
            INSERT INTO BrokerWebsite_HomePageTemplates
                (IdCategory, Title, PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                 PrimaryFont, SecondaryFont, UserTheme, PreviewImage, Sections,
                 IdWebsite, IsCurrentTemplate, IsDeleted, DateCreated, DateUpdated)
            OUTPUT INSERTED.TemplateId
            VALUES
                (@IdCategory, @Title, @PrimaryColor, @SecondaryColor, @TertiaryColor, @AccentColor,
                 @PrimaryFont, @SecondaryFont, @UserTheme, @PreviewImage, @Sections,
                 @idWebsite, 0, 0, GETDATE(), GETDATE())
            """, new
        {
            idWebsite,
            req.IdCategory, req.Title,
            req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
            req.PrimaryFont, req.SecondaryFont,
            req.UserTheme, req.PreviewImage, req.Sections
        });
    }

    public async Task ActivateHomepageTemplateAsync(int idWebsite, int templateId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 0
            WHERE  IdWebsite = @idWebsite

            UPDATE BrokerWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 1, DateActivated = GETDATE(), DateUpdated = GETDATE()
            WHERE  IdWebsite = @idWebsite AND TemplateId = @templateId
            """, new { idWebsite, templateId });
    }

    public async Task DeleteHomepageTemplateAsync(int idWebsite, int templateId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_HomePageTemplates
            SET    IsDeleted = 1, DateUpdated = GETDATE()
            WHERE  IdWebsite = @idWebsite AND TemplateId = @templateId
            """, new { idWebsite, templateId });
    }

    // ── Style Management ────────────────────────────────────────────────

    public async Task<StyleManagement?> GetStyleManagementAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<StyleManagement>("""
            SELECT IdWebsite, ColorSet, Fonts,
                   PrimaryColor, SecondaryColor, BackgroundAccent,
                   SectionTitle, HeaderText, HeaderBackground
            FROM   BrokerWebsite_StyleManagement
            WHERE  IdWebsite = @idWebsite
            """, new { idWebsite });
    }

    public async Task SaveStyleManagementAsync(int idWebsite, StyleManagement style)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (SELECT 1 FROM BrokerWebsite_StyleManagement WHERE IdWebsite = @idWebsite)
                UPDATE BrokerWebsite_StyleManagement
                SET    ColorSet         = @ColorSet,
                       Fonts            = @Fonts,
                       PrimaryColor     = @PrimaryColor,
                       SecondaryColor   = @SecondaryColor,
                       BackgroundAccent = @BackgroundAccent,
                       SectionTitle     = @SectionTitle,
                       HeaderText       = @HeaderText,
                       HeaderBackground = @HeaderBackground
                WHERE  IdWebsite = @idWebsite
            ELSE
                INSERT INTO BrokerWebsite_StyleManagement
                    (IdWebsite, ColorSet, Fonts, PrimaryColor, SecondaryColor,
                     BackgroundAccent, SectionTitle, HeaderText, HeaderBackground)
                VALUES
                    (@idWebsite, @ColorSet, @Fonts, @PrimaryColor, @SecondaryColor,
                     @BackgroundAccent, @SectionTitle, @HeaderText, @HeaderBackground)
            """, new
        {
            idWebsite,
            style.ColorSet, style.Fonts,
            style.PrimaryColor, style.SecondaryColor, style.BackgroundAccent,
            style.SectionTitle, style.HeaderText, style.HeaderBackground
        });
    }

    // ── Fonts ──────────────────────────────────────────────────────────────

    public async Task<IEnumerable<WebsiteFont>> GetFontsAsync(int idWebsite)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<WebsiteFont>("""
            SELECT Name, URL AS Url, Type
            FROM   Configuration_BrokerWebsite_Fonts
            WHERE  IdWebsite = 0 OR IdWebsite = @idWebsite
            ORDER  BY Name, Type
            """, new { idWebsite });
    }
}
