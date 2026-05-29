using VelocityCRM.Core.Activities;

namespace VelocityCRM.Core.Contacts;

public interface IContactMailService
{
    /// <summary>
    /// Queues an outbound email in mailer.mail_queue and logs a CRM activity
    /// in a single transaction. Returns null if the contact is not found.
    /// </summary>
    Task<Activity?> SendEmailAsync(
        Guid    orgId,
        Guid    agentId,
        Guid    contactId,
        Guid?   personId,
        string  to,
        string? cc,
        string  subject,
        string  html,
        string? text);
}
