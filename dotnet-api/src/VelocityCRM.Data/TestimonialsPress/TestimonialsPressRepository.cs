using System.Data;
using Dapper;
using VelocityCRM.Core.TestimonialsPress;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.TestimonialsPress;

public class TestimonialsPressRepository(DbConnectionFactory db) : ITestimonialsPressRepository
{
    private const string TestimonialColumns = """
        id         AS Id,
        name       AS Name,
        comment    AS Comment,
        created_at AS CreatedAt,
        updated_at AS UpdatedAt
        """;

    private const string PressColumns = """
        id          AS Id,
        title       AS Title,
        image_url   AS ImageUrl,
        description AS Description,
        source      AS Source,
        url         AS Url,
        created_at  AS CreatedAt,
        updated_at  AS UpdatedAt
        """;

    // ── Broker Testimonials ───────────────────────────────────────────────────

    public async Task<IEnumerable<TestimonialDto>> GetBrokerTestimonialsAsync(Guid orgId)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<TestimonialDto>($"""
            SELECT {TestimonialColumns}
            FROM   website_studio.testimonials
            WHERE  website_type = 'broker' AND org_id = @OrgId
            ORDER  BY created_at DESC, id DESC
            """, new { OrgId = orgId });
    }

    public async Task<Guid> CreateBrokerTestimonialAsync(Guid orgId, Guid appUserId, SaveTestimonialRequest req)
    {
        using var conn = db.Create();
        var newId = await conn.ExecuteScalarAsync<Guid>("""
            INSERT INTO website_studio.testimonials
                (website_type, org_id, app_user_id, name, comment)
            VALUES
                ('broker', @OrgId, @AppUserId, @Name, @Comment)
            RETURNING id
            """, new { OrgId = orgId, AppUserId = appUserId, req.Name, req.Comment });

        await WriteChangeLogAsync(conn, "broker", orgId, null);
        return newId;
    }

    public async Task UpdateBrokerTestimonialAsync(Guid orgId, Guid id, SaveTestimonialRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.testimonials
            SET    name    = @Name,
                   comment = @Comment
            WHERE  website_type = 'broker' AND org_id = @OrgId AND id = @Id
            """, new { OrgId = orgId, Id = id, req.Name, req.Comment });

        await WriteChangeLogAsync(conn, "broker", orgId, null);
    }

    public async Task DeleteBrokerTestimonialAsync(Guid orgId, Guid id)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM website_studio.testimonials
            WHERE  website_type = 'broker' AND org_id = @OrgId AND id = @Id
            """, new { OrgId = orgId, Id = id });

        await WriteChangeLogAsync(conn, "broker", orgId, null);
    }

    // ── Agent Testimonials ────────────────────────────────────────────────────

    public async Task<IEnumerable<TestimonialDto>> GetAgentTestimonialsAsync(Guid appUserId)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<TestimonialDto>($"""
            SELECT {TestimonialColumns}
            FROM   website_studio.testimonials
            WHERE  website_type = 'agent' AND app_user_id = @AppUserId
            ORDER  BY created_at DESC, id DESC
            """, new { AppUserId = appUserId });
    }

    public async Task<Guid> CreateAgentTestimonialAsync(Guid appUserId, Guid? orgId, SaveTestimonialRequest req)
    {
        using var conn = db.Create();
        var newId = await conn.ExecuteScalarAsync<Guid>("""
            INSERT INTO website_studio.testimonials
                (website_type, org_id, app_user_id, name, comment)
            VALUES
                ('agent', @OrgId, @AppUserId, @Name, @Comment)
            RETURNING id
            """, new { OrgId = orgId, AppUserId = appUserId, req.Name, req.Comment });

        await WriteChangeLogAsync(conn, "agent", null, appUserId);
        return newId;
    }

    public async Task UpdateAgentTestimonialAsync(Guid appUserId, Guid id, SaveTestimonialRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.testimonials
            SET    name    = @Name,
                   comment = @Comment
            WHERE  website_type = 'agent' AND app_user_id = @AppUserId AND id = @Id
            """, new { AppUserId = appUserId, Id = id, req.Name, req.Comment });

        await WriteChangeLogAsync(conn, "agent", null, appUserId);
    }

    public async Task DeleteAgentTestimonialAsync(Guid appUserId, Guid id)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM website_studio.testimonials
            WHERE  website_type = 'agent' AND app_user_id = @AppUserId AND id = @Id
            """, new { AppUserId = appUserId, Id = id });

        await WriteChangeLogAsync(conn, "agent", null, appUserId);
    }

    // ── Broker Press ──────────────────────────────────────────────────────────

    public async Task<IEnumerable<PressItemDto>> GetBrokerPressAsync(Guid orgId)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<PressItemDto>($"""
            SELECT {PressColumns}
            FROM   website_studio.press
            WHERE  website_type = 'broker' AND org_id = @OrgId
            ORDER  BY created_at DESC, id DESC
            """, new { OrgId = orgId });
    }

    public async Task<Guid> CreateBrokerPressItemAsync(Guid orgId, Guid appUserId, SavePressItemRequest req)
    {
        using var conn = db.Create();
        var newId = await conn.ExecuteScalarAsync<Guid>("""
            INSERT INTO website_studio.press
                (website_type, org_id, app_user_id, title, image_url, description, source, url)
            VALUES
                ('broker', @OrgId, @AppUserId, @Title, @ImageUrl, @Description, @Source, @Url)
            RETURNING id
            """, new { OrgId = orgId, AppUserId = appUserId, req.Title, req.ImageUrl, req.Description, req.Source, req.Url });

        await WriteChangeLogAsync(conn, "broker", orgId, null);
        return newId;
    }

    public async Task UpdateBrokerPressItemAsync(Guid orgId, Guid id, SavePressItemRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.press
            SET    title       = @Title,
                   image_url   = @ImageUrl,
                   description = @Description,
                   source      = @Source,
                   url         = @Url
            WHERE  website_type = 'broker' AND org_id = @OrgId AND id = @Id
            """, new { OrgId = orgId, Id = id, req.Title, req.ImageUrl, req.Description, req.Source, req.Url });

        await WriteChangeLogAsync(conn, "broker", orgId, null);
    }

    public async Task DeleteBrokerPressItemAsync(Guid orgId, Guid id)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM website_studio.press
            WHERE  website_type = 'broker' AND org_id = @OrgId AND id = @Id
            """, new { OrgId = orgId, Id = id });

        await WriteChangeLogAsync(conn, "broker", orgId, null);
    }

    // ── Agent Press ───────────────────────────────────────────────────────────

    public async Task<IEnumerable<PressItemDto>> GetAgentPressAsync(Guid appUserId)
    {
        using var conn = db.Create();
        return await conn.QueryAsync<PressItemDto>($"""
            SELECT {PressColumns}
            FROM   website_studio.press
            WHERE  website_type = 'agent' AND app_user_id = @AppUserId
            ORDER  BY created_at DESC, id DESC
            """, new { AppUserId = appUserId });
    }

    public async Task<Guid> CreateAgentPressItemAsync(Guid appUserId, Guid? orgId, SavePressItemRequest req)
    {
        using var conn = db.Create();
        var newId = await conn.ExecuteScalarAsync<Guid>("""
            INSERT INTO website_studio.press
                (website_type, org_id, app_user_id, title, image_url, description, source, url)
            VALUES
                ('agent', @OrgId, @AppUserId, @Title, @ImageUrl, @Description, @Source, @Url)
            RETURNING id
            """, new { OrgId = orgId, AppUserId = appUserId, req.Title, req.ImageUrl, req.Description, req.Source, req.Url });

        await WriteChangeLogAsync(conn, "agent", null, appUserId);
        return newId;
    }

    public async Task UpdateAgentPressItemAsync(Guid appUserId, Guid id, SavePressItemRequest req)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            UPDATE website_studio.press
            SET    title       = @Title,
                   image_url   = @ImageUrl,
                   description = @Description,
                   source      = @Source,
                   url         = @Url
            WHERE  website_type = 'agent' AND app_user_id = @AppUserId AND id = @Id
            """, new { AppUserId = appUserId, Id = id, req.Title, req.ImageUrl, req.Description, req.Source, req.Url });

        await WriteChangeLogAsync(conn, "agent", null, appUserId);
    }

    public async Task DeleteAgentPressItemAsync(Guid appUserId, Guid id)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync("""
            DELETE FROM website_studio.press
            WHERE  website_type = 'agent' AND app_user_id = @AppUserId AND id = @Id
            """, new { AppUserId = appUserId, Id = id });

        await WriteChangeLogAsync(conn, "agent", null, appUserId);
    }

    // ── Change Log ────────────────────────────────────────────────────────────

    private static async Task WriteChangeLogAsync(
        IDbConnection conn, string websiteType, Guid? orgId, Guid? appUserId)
    {
        await conn.ExecuteAsync("""
            INSERT INTO website_studio.change_log (website_type, org_id, app_user_id)
            VALUES (@WebsiteType::website_studio.website_type, @OrgId::uuid, @AppUserId::uuid)
            """,
            new { WebsiteType = websiteType, OrgId = orgId?.ToString(), AppUserId = appUserId?.ToString() });
    }
}
