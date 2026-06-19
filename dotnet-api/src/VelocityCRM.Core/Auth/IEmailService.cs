namespace VelocityCRM.Core.Auth;

public interface IEmailService
{
    Task SendPasswordResetAsync(string toEmail, string toName, string resetLink);
    Task SendInviteAsync(string toEmail, string toName, string inviteLink, string invitedByName);
    Task SendVerificationEmailAsync(string toEmail, string toName, string verificationLink);
}
