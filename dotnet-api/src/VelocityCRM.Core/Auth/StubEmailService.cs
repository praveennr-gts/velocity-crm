using Microsoft.Extensions.Logging;

namespace VelocityCRM.Core.Auth;

/// <summary>Logs emails to console. Replace with SendGrid/SES before production.</summary>
public class StubEmailService(ILogger<StubEmailService> logger) : IEmailService
{
    public Task SendPasswordResetAsync(string toEmail, string toName, string resetLink)
    {
        logger.LogInformation("[EMAIL] Password reset → {Name} <{Email}>\n  Link: {Link}",
            toName, toEmail, resetLink);
        return Task.CompletedTask;
    }

    public Task SendInviteAsync(string toEmail, string toName, string inviteLink, string invitedByName)
    {
        logger.LogInformation("[EMAIL] Invite → {Name} <{Email}> (from {InvitedBy})\n  Link: {Link}",
            toName, toEmail, invitedByName, inviteLink);
        return Task.CompletedTask;
    }

    public Task SendVerificationEmailAsync(string toEmail, string toName, string verificationLink)
    {
        logger.LogInformation("[EMAIL] Verify email → {Name} <{Email}>\n  Link: {Link}",
            toName, toEmail, verificationLink);
        return Task.CompletedTask;
    }
}
