using Dapper;
using VelocityCRM.Core.Campaigns;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Campaigns;

public class CampaignRepository(DbConnectionFactory factory) : ICampaignRepository
{
    // Returns drip campaigns a contact (identified by email) is enrolled in,
    // with per-contact open/click stats from email_tracking.
    // All tables live in the mailer schema on the same PostgreSQL instance.
    private const string ListByEmail = """
        SELECT
            dec.id::text                                                    AS Id,
            deq.id                                                          AS DripEmailId,
            deq.subject                                                     AS Name,
            deq.status                                                      AS DripStatus,
            dec.status                                                      AS ContactStatus,
            dec.created_at                                                  AS EnrolledAt,
            COUNT(DISTINCT ce.id)::int                                      AS EmailsSent,
            COUNT(et.id) FILTER (WHERE et.action = 'open')::int            AS Opens,
            COUNT(et.id) FILTER (WHERE et.action = 'click')::int           AS Clicks
        FROM  mailer.drip_email_contacts dec
        JOIN  mailer.drip_email_queue    deq ON deq.id = dec.drip_email_id
        LEFT  JOIN mailer.campaign_emails ce
               ON  ce.id_drip_email = deq.id
               AND ce.contact_email  = dec.contact_data->>'ContactEmail'
        LEFT  JOIN mailer.email_tracking et
               ON  et.validation_guid = ce.validation_guid
        WHERE dec.contact_data->>'ContactEmail' = @Email
        GROUP BY dec.id, deq.id, deq.subject, deq.status, dec.status, dec.created_at
        ORDER BY dec.created_at DESC
        LIMIT  50
        """;

    public async Task<IEnumerable<ContactCampaign>> GetByContactEmailAsync(string email)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactCampaign>(ListByEmail, new { Email = email });
    }
}
