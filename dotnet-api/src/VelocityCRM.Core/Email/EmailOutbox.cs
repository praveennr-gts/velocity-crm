namespace VelocityCRM.Core.Email;

public record EmailOutbox(
    Guid        Id,
    Guid        OrgId,
    Guid        AgentId,
    Guid?       ContactId,
    string      ToAddress,
    string      FromAddress,
    string?     ReplyTo,
    string      Subject,
    string      BodyHtml,
    string?     BodyText,
    string[]    Cc,
    string[]    Bcc,
    string      Transport,
    int?        SmtpConfigId,
    string      Status,
    string?     SgMessageId,
    int         RetryCount,
    DateTime?   NextRetryAt,
    DateTime?   SentAt,
    string?     ErrorMessage,
    bool        ActivityLogged,
    DateTime    CreatedAt,
    DateTime    UpdatedAt
);

public interface IEmailOutboxRepository
{
    Task<EmailOutbox> EnqueueAsync(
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
        int?     smtpConfigId);

    Task<(IEnumerable<EmailOutbox> Items, int Total)> ListAsync(
        Guid    orgId,
        Guid    agentId,
        string? status,
        Guid?   contactId,
        int     page,
        int     limit);

    Task<EmailOutbox?> GetAsync(Guid id, Guid orgId, Guid agentId);

    Task<bool> CancelAsync(Guid id, Guid orgId, Guid agentId);
}
