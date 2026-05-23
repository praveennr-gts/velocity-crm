using Microsoft.Extensions.Logging;
using VelocityCRM.Core.Interfaces;

namespace VelocityCRM.Core.Services;

/// <summary>
/// Logs emails to console instead of sending them.
/// Replace with a real implementation (SendGrid, SES, SMTP) before production.
/// </summary>
public class StubEmailService(ILogger<StubEmailService> logger) : IEmailService
{
    public Task SendPasswordResetAsync(string toEmail, string toName, string resetLink)
    {
        logger.LogInformation(
            "[EMAIL] Password reset → {Name} <{Email}>\n  Link: {Link}",
            toName, toEmail, resetLink);
        return Task.CompletedTask;
    }

    public Task SendInviteAsync(string toEmail, string toName, string inviteLink, string invitedByName)
    {
        logger.LogInformation(
            "[EMAIL] Invite → {Name} <{Email}> (from {InvitedBy})\n  Link: {Link}",
            toName, toEmail, invitedByName, inviteLink);
        return Task.CompletedTask;
    }
}
