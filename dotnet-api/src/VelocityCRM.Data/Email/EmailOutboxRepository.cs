using Dapper;
using VelocityCRM.Core.Email;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Email;

public class EmailOutboxRepository(DbConnectionFactory factory) : IEmailOutboxRepository
{
    const string FROM_ADDRESS = "crm@suite.gabriels.ai";

    public async Task<EmailOutbox> EnqueueAsync(
        Guid     orgId,
        Guid     agentId,
        Guid?    contactId,
        string   toAddress,
        string   replyTo,
        string   subject,
        string   bodyHtml,
        string?  bodyText,
        string[] cc,
        string[] bcc,
        string   transport,
        int?     smtpConfigId)
    {
        using var conn = factory.Create();
        conn.Open();

        return await conn.QuerySingleAsync<EmailOutbox>("""
            INSERT INTO public.email_outbox
              (org_id, agent_id, contact_id, to_address, from_address, reply_to,
               subject, body_html, body_text, cc, bcc, transport, smtp_config_id)
            VALUES
              (@OrgId, @AgentId, @ContactId, @ToAddress, @FromAddress, @ReplyTo,
               @Subject, @BodyHtml, @BodyText, @Cc, @Bcc, @Transport, @SmtpConfigId)
            RETURNING *
            """,
            new
            {
                OrgId        = orgId,
                AgentId      = agentId,
                ContactId    = contactId,
                ToAddress    = toAddress,
                FromAddress  = FROM_ADDRESS,
                ReplyTo      = replyTo,
                Subject      = subject,
                BodyHtml     = bodyHtml,
                BodyText     = bodyText,
                Cc           = cc,
                Bcc          = bcc,
                Transport    = transport,
                SmtpConfigId = smtpConfigId,
            });
    }

    public async Task<(IEnumerable<EmailOutbox> Items, int Total)> ListAsync(
        Guid    orgId,
        Guid    agentId,
        string? status,
        Guid?   contactId,
        int     page,
        int     limit)
    {
        using var conn = factory.Create();
        conn.Open();

        var where = "WHERE org_id = @OrgId AND agent_id = @AgentId";
        if (status    is not null) where += " AND status     = @Status";
        if (contactId is not null) where += " AND contact_id = @ContactId";

        var offset = (page - 1) * limit;

        var total = await conn.ExecuteScalarAsync<int>(
            $"SELECT COUNT(*) FROM public.email_outbox {where}",
            new { OrgId = orgId, AgentId = agentId, Status = status, ContactId = contactId });

        var items = await conn.QueryAsync<EmailOutbox>(
            $"SELECT * FROM public.email_outbox {where} ORDER BY created_at DESC LIMIT @Limit OFFSET @Offset",
            new { OrgId = orgId, AgentId = agentId, Status = status, ContactId = contactId, Limit = limit, Offset = offset });

        return (items, total);
    }

    public async Task<EmailOutbox?> GetAsync(Guid id, Guid orgId, Guid agentId)
    {
        using var conn = factory.Create();
        conn.Open();

        return await conn.QuerySingleOrDefaultAsync<EmailOutbox>(
            "SELECT * FROM public.email_outbox WHERE id = @Id AND org_id = @OrgId AND agent_id = @AgentId",
            new { Id = id, OrgId = orgId, AgentId = agentId });
    }

    public async Task<bool> CancelAsync(Guid id, Guid orgId, Guid agentId)
    {
        using var conn = factory.Create();
        conn.Open();

        var affected = await conn.ExecuteAsync("""
            UPDATE public.email_outbox
            SET status = 'cancelled', updated_at = now()
            WHERE id = @Id AND org_id = @OrgId AND agent_id = @AgentId AND status = 'queued'
            """,
            new { Id = id, OrgId = orgId, AgentId = agentId });

        return affected > 0;
    }
}
