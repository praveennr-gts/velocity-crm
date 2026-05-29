using Dapper;
using VelocityCRM.Core.Activities;
using VelocityCRM.Core.Contacts;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Contacts;

public class ContactMailService(DbConnectionFactory factory) : IContactMailService
{
    public async Task<Activity?> SendEmailAsync(
        Guid    orgId,
        Guid    agentId,
        Guid    contactId,
        Guid?   personId,
        string  to,
        string? cc,
        string  subject,
        string  html,
        string? text)
    {
        using var conn = factory.Create();
        conn.Open();
        using var tx = conn.BeginTransaction();

        try
        {
            // Verify contact belongs to this org/agent
            var exists = await conn.ExecuteScalarAsync<bool>(
                "SELECT 1 FROM contacts WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL",
                new { Id = contactId, OrgId = orgId },
                tx);

            if (!exists) return null;

            // Queue for delivery by the mailer worker
            await conn.ExecuteAsync("""
                INSERT INTO mailer.mail_queue
                  (to_address, cc_address, subject, body, body_text, status, type)
                VALUES
                  (@To, @Cc, @Subject, @Html, @Text, 0, 'transactional')
                """,
                new { To = to, Cc = cc, Subject = subject, Html = html, Text = text ?? "" },
                tx);

            var now = DateTime.UtcNow;
            var message = text is { Length: > 500 } ? text[..500] : (text ?? "");

            // Log the outbound email as a CRM activity
            var activity = await conn.QuerySingleAsync<Activity>("""
                INSERT INTO activities
                  (id, org_id, agent_id, contact_id, person_id,
                   type, status, d, dt, subject, message, direction, source)
                VALUES
                  (@Id, @OrgId, @AgentId, @ContactId, @PersonId,
                   'Email', 'completed', @D, @Dt, @Subject, @Message, 'outbound', 'crm')
                RETURNING *
                """,
                new {
                    Id        = Guid.NewGuid(),
                    OrgId     = orgId,
                    AgentId   = agentId,
                    ContactId = contactId,
                    PersonId  = personId,
                    D         = DateOnly.FromDateTime(now),
                    Dt        = now,
                    Subject   = subject,
                    Message   = message,
                },
                tx);

            tx.Commit();
            return activity;
        }
        catch
        {
            tx.Rollback();
            throw;
        }
    }
}
