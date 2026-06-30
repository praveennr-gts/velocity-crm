using Dapper;
using VelocityCRM.Core.AgentWebsite;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.AgentWebsite;

public class AgentWebsiteRepository(LegacyDbConnectionFactory db) : IAgentWebsiteRepository
{
    // ── Config ────────────────────────────────────────────────────────────────

    public async Task<AgentWebsiteConfig?> GetConfigAsync(int idAppUser, string idAgent)
    {
        using var conn = db.Create();

        var url = await conn.QueryFirstOrDefaultAsync<string?>(
            "SELECT AgentWebsiteUrl FROM AppUser WHERE IdAppUser = @idAppUser",
            new { idAppUser });

        var gts = await conn.QueryFirstOrDefaultAsync<string?>(
            "SELECT GTSAgentId FROM Configuration_AgentWebsites WHERE IdAgent = @idAgent",
            new { idAgent });

        var payload = await conn.QueryFirstOrDefaultAsync<string?>(
            "SELECT TOP 1 DefaultPayLoad FROM BrokerWebsite_AgentWebsiteDefaultDefaultPayLoad");

        return new AgentWebsiteConfig(payload, url, gts);
    }

    // ── Activation ────────────────────────────────────────────────────────────

    public async Task<AgentActivationStatus?> GetActivationStatusAsync(string idAgent)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentActivationStatus>("""
            SELECT TOP 1
                CAST(ISNULL(Status, 0) AS bit)        AS IsActive,
                CAST(ISNULL(IsTeam, 0)  AS bit)        AS IsTeam,
                DateDeactivated
            FROM BrokerWebsite_AgentWebsiteCreatedLog
            WHERE IdAgent = @idAgent
            ORDER BY DateCreated DESC
            """, new { idAgent });
    }

    public async Task ActivateAsync(int idAppUser, string idAgent, int idWebsite)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            IF EXISTS (
                SELECT 1 FROM BrokerWebsite_AgentWebsiteCreatedLog
                WHERE IdAgent = @idAgent AND IdWebsite = @idWebsite)
            BEGIN
                UPDATE BrokerWebsite_AgentWebsiteCreatedLog
                SET    Status          = 1,
                       DateDeactivated = NULL,
                       ProcessStatus   = 0
                WHERE  IdAgent = @idAgent AND IdWebsite = @idWebsite
            END
            ELSE
            BEGIN
                INSERT INTO BrokerWebsite_AgentWebsiteCreatedLog
                    (IdWebsite, IdAgent, DateCreated, ProcessStatus, Status)
                VALUES
                    (@idWebsite, @idAgent, GETDATE(), 0, 1)
            END
            """, new { idAppUser, idAgent, idWebsite });
    }

    public async Task DeactivateAsync(string idAgent)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE BrokerWebsite_AgentWebsiteCreatedLog
            SET    Status          = 0,
                   DateDeactivated = GETDATE()
            WHERE  IdAgent = @idAgent
            """, new { idAgent });
    }

    // ── Homepage templates ────────────────────────────────────────────────────

    public async Task<IEnumerable<AgentHomepageTemplate>> GetTemplatesAsync(int idAppUser)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<AgentHomepageTemplate>("""
            SELECT TemplateId, IdCategory, Title,
                   PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                   PrimaryFont, SecondaryFont, UserTheme, IsCurrentTemplate,
                   PreviewImage, Sections, IsDeleted,
                   DateCreated, DateUpdated, DateActivated
            FROM   AgentWebsite_HomePageTemplates
            WHERE  IdAppUser = @idAppUser AND (IsDeleted = 0 OR IsDeleted IS NULL)
            ORDER  BY DateCreated DESC
            """, new { idAppUser });
    }

    public async Task<AgentHomepageTemplate?> GetTemplateByIdAsync(int idAppUser, int templateId)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentHomepageTemplate>("""
            SELECT TemplateId, IdCategory, Title,
                   PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                   PrimaryFont, SecondaryFont, UserTheme, IsCurrentTemplate,
                   PreviewImage, Sections, IsDeleted,
                   DateCreated, DateUpdated, DateActivated
            FROM   AgentWebsite_HomePageTemplates
            WHERE  IdAppUser = @idAppUser AND TemplateId = @templateId
              AND  (IsDeleted = 0 OR IsDeleted IS NULL)
            """, new { idAppUser, templateId });
    }

    public async Task<AgentHomepageTemplate?> GetActiveTemplateAsync(int idAppUser)
    {
        using var conn = db.Create();
        return await conn.QueryFirstOrDefaultAsync<AgentHomepageTemplate>("""
            SELECT TOP 1
                   TemplateId, IdCategory, Title,
                   PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                   PrimaryFont, SecondaryFont, UserTheme, IsCurrentTemplate,
                   PreviewImage, Sections, IsDeleted,
                   DateCreated, DateUpdated, DateActivated
            FROM   AgentWebsite_HomePageTemplates
            WHERE  IdAppUser = @idAppUser
              AND  IsCurrentTemplate = 1
              AND  (IsDeleted = 0 OR IsDeleted IS NULL)
            """, new { idAppUser });
    }

    public async Task<int> SaveTemplateAsync(int idAppUser, SaveAgentTemplateRequest req, int? templateId = null)
    {
        using var conn = db.Create();

        if (templateId.HasValue)
        {
            await conn.ExecuteAsync("""
                UPDATE AgentWebsite_HomePageTemplates
                SET    IdCategory     = @IdCategory,
                       Title          = @Title,
                       PrimaryColor   = @PrimaryColor,
                       SecondaryColor = @SecondaryColor,
                       TertiaryColor  = @TertiaryColor,
                       AccentColor    = @AccentColor,
                       PrimaryFont    = @PrimaryFont,
                       SecondaryFont  = @SecondaryFont,
                       UserTheme      = @UserTheme,
                       PreviewImage   = @PreviewImage,
                       Sections       = @Sections,
                       DateUpdated    = GETDATE()
                WHERE  IdAppUser = @idAppUser AND TemplateId = @templateId
                  AND  (IsDeleted = 0 OR IsDeleted IS NULL)
                """, new
            {
                idAppUser, templateId,
                req.IdCategory, req.Title,
                req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
                req.PrimaryFont, req.SecondaryFont,
                req.UserTheme, req.PreviewImage, req.Sections
            });
            return templateId.Value;
        }

        return await conn.ExecuteScalarAsync<int>("""
            INSERT INTO AgentWebsite_HomePageTemplates
                (IdCategory, Title, PrimaryColor, SecondaryColor, TertiaryColor, AccentColor,
                 PrimaryFont, SecondaryFont, UserTheme, PreviewImage, Sections,
                 IdAppUser, IsCurrentTemplate, IsDeleted, DateCreated, DateUpdated)
            OUTPUT INSERTED.TemplateId
            VALUES
                (@IdCategory, @Title, @PrimaryColor, @SecondaryColor, @TertiaryColor, @AccentColor,
                 @PrimaryFont, @SecondaryFont, @UserTheme, @PreviewImage, @Sections,
                 @idAppUser, 0, 0, GETDATE(), GETDATE())
            """, new
        {
            idAppUser,
            req.IdCategory, req.Title,
            req.PrimaryColor, req.SecondaryColor, req.TertiaryColor, req.AccentColor,
            req.PrimaryFont, req.SecondaryFont,
            req.UserTheme, req.PreviewImage, req.Sections
        });
    }

    public async Task ActivateTemplateAsync(int idAppUser, int templateId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE AgentWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 0,
                   DateUpdated       = GETDATE()
            WHERE  IdAppUser = @idAppUser;

            UPDATE AgentWebsite_HomePageTemplates
            SET    IsCurrentTemplate = 1,
                   DateActivated     = GETDATE(),
                   DateUpdated       = GETDATE()
            WHERE  IdAppUser = @idAppUser AND TemplateId = @templateId;
            """, new { idAppUser, templateId });
    }

    public async Task DeleteTemplateAsync(int idAppUser, int templateId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE AgentWebsite_HomePageTemplates
            SET    IsDeleted   = 1,
                   DateUpdated = GETDATE()
            WHERE  IdAppUser = @idAppUser AND TemplateId = @templateId
            """, new { idAppUser, templateId });
    }

    // ── Publish ───────────────────────────────────────────────────────────────

    public async Task<AgentPublishStatus> GetPublishStatusAsync(int idAppUser)
    {
        using var conn = db.Create();

        var row = await conn.QueryFirstOrDefaultAsync<(bool IsActivated, DateTime? LastPublishDate)>("""
            SELECT
                CAST(CASE WHEN ac.IdAgent IS NOT NULL THEN 1 ELSE 0 END AS bit) AS IsActivated,
                au.AgentWebsiteLastPublishedDate AS LastPublishDate
            FROM AppUser au
            LEFT JOIN AppUser_Contexts ctx
                ON ctx.IdAppUser = au.IdAppUser AND ctx.IsDefault = 1
            LEFT JOIN BrokerWebsite_AgentWebsiteCreatedLog ac
                ON ac.IdAgent = ctx.IdAgent AND ac.Status = 1
            WHERE au.IdAppUser = @idAppUser
            """, new { idAppUser });

        return new AgentPublishStatus(
            SaveEnabled:    true,
            PublishEnabled: row.IsActivated,
            LastPublishDate: row.LastPublishDate);
    }

    public async Task RecordPublishAsync(int idAppUser, string idAgent)
    {
        using var conn = db.Create();

        // Look up account context for the publish log
        var ctx = await conn.QueryFirstOrDefaultAsync<(int IdWebsite, int IdAccount, int IdAccountGroup)>("""
            SELECT TOP 1
                ISNULL(bw.IdWebsite, 0) AS IdWebsite,
                c.IdAccount,
                c.IdAccountGroup
            FROM AppUser_Contexts c
            LEFT JOIN BrokerWebsite_AgentWebsiteCreatedLog bw
                ON bw.IdAgent = c.IdAgent
            WHERE c.IdAppUser = @idAppUser AND c.IsDefault = 1
            """, new { idAppUser });

        await conn.ExecuteAsync("""
            INSERT INTO AgentWebsite_Published_Log
                (IdWebsite, IdAccount, IdAccountGroup, IdAgent, PublishedDate, IdAppUSer, IsSynced)
            VALUES
                (@idWebsite, @idAccount, @idAccountGroup, @idAgent, GETDATE(), @idAppUser, 0);

            UPDATE AppUser
            SET    AgentWebsiteLastPublishedDate = GETDATE()
            WHERE  IdAppUser = @idAppUser;
            """, new
        {
            idWebsite      = ctx.IdWebsite,
            idAccount      = ctx.IdAccount,
            idAccountGroup = ctx.IdAccountGroup,
            idAgent,
            idAppUser
        });
    }
}
