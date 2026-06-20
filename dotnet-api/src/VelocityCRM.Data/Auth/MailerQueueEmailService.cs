using Dapper;
using VelocityCRM.Core.Auth;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Auth;

/// <summary>
/// Delivers auth emails by inserting into mailer.mail_queue.
/// The Mailer microservice polls the table every 5 s and delivers via SMTP/SendGrid.
/// From address and SMTP credentials come from the default smtp_config row (is_default = true).
/// </summary>
public class MailerQueueEmailService(DbConnectionFactory factory) : IEmailService
{
    private const string Primary = "#4F46E5";

    public Task SendVerificationEmailAsync(string toEmail, string toName, string verificationLink)
    {
        var subject = "Verify your Velocity CRM account";
        var html = BuildEmail(
            heading:  "Confirm your email address",
            greeting: $"Hi {EscapeHtml(toName)},",
            body:     "Thanks for signing up to Velocity CRM. Click the button below to verify your email address and activate your account.",
            ctaLabel: "Verify Email",
            ctaLink:  verificationLink,
            expiry:   "This link expires in 24 hours.");
        var text = $"Hi {toName},\n\nVerify your Velocity CRM account:\n{verificationLink}\n\nThis link expires in 24 hours.";
        return Enqueue("auth-verification", toEmail, subject, html, text);
    }

    public Task SendPasswordResetAsync(string toEmail, string toName, string resetLink)
    {
        var subject = "Reset your Velocity CRM password";
        var html = BuildEmail(
            heading:  "Password reset request",
            greeting: $"Hi {EscapeHtml(toName)},",
            body:     "We received a request to reset your password. Click the button below to choose a new one.",
            ctaLabel: "Reset Password",
            ctaLink:  resetLink,
            expiry:   "This link expires in 1 hour. If you didn't request a reset, you can safely ignore this email.");
        var text = $"Hi {toName},\n\nReset your Velocity CRM password:\n{resetLink}\n\nThis link expires in 1 hour.";
        return Enqueue("auth-reset", toEmail, subject, html, text);
    }

    public Task SendInviteAsync(string toEmail, string toName, string inviteLink, string invitedByName)
    {
        var subject = $"{invitedByName} invited you to Velocity CRM";
        var html = BuildEmail(
            heading:  "You've been invited",
            greeting: $"Hi {EscapeHtml(toName)},",
            body:     $"{EscapeHtml(invitedByName)} has invited you to join their team on Velocity CRM. Set up your account to get started.",
            ctaLabel: "Set up your account",
            ctaLink:  inviteLink,
            expiry:   "This invitation expires in 7 days.");
        var text = $"Hi {toName},\n\n{invitedByName} invited you to Velocity CRM:\n{inviteLink}\n\nThis invitation expires in 7 days.";
        return Enqueue("auth-invite", toEmail, subject, html, text);
    }

    private async Task Enqueue(string type, string toEmail, string subject, string html, string text)
    {
        using var conn = factory.Create();
        conn.Open();
        await conn.ExecuteAsync(
            """
            INSERT INTO mailer.mail_queue
              (type, to_address, subject, body, body_text, status)
            VALUES
              (@Type, @ToAddress, @Subject, @Body, @BodyText, 0)
            """,
            new { Type = type, ToAddress = toEmail, Subject = subject, Body = html, BodyText = text });
    }

    private static string BuildEmail(
        string heading, string greeting, string body,
        string ctaLabel, string ctaLink, string expiry)
    {
        return $"""
            <!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width,initial-scale=1.0">
            </head>
            <body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:40px 16px;">
                <tr><td align="center">
                  <table cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;width:100%;max-width:520px;">

                    <tr><td style="background:{Primary};padding:28px 40px;">
                      <div style="color:#ffffff;font-size:20px;font-weight:700;letter-spacing:-0.3px;">Velocity CRM</div>
                    </td></tr>

                    <tr><td style="padding:40px;">
                      <h1 style="margin:0 0 16px;font-size:20px;font-weight:700;color:#111827;">{EscapeHtml(heading)}</h1>
                      <p style="margin:0 0 12px;font-size:15px;color:#374151;line-height:1.6;">{EscapeHtml(greeting)}</p>
                      <p style="margin:0 0 32px;font-size:15px;color:#374151;line-height:1.6;">{EscapeHtml(body)}</p>

                      <div style="margin-bottom:32px;">
                        <a href="{ctaLink}"
                           style="display:inline-block;background:{Primary};color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:8px;font-weight:600;font-size:15px;">
                          {EscapeHtml(ctaLabel)}
                        </a>
                      </div>

                      <p style="margin:0 0 8px;font-size:13px;color:#6b7280;">Or copy and paste this link into your browser:</p>
                      <p style="margin:0 0 24px;font-size:13px;color:{Primary};word-break:break-all;">{ctaLink}</p>

                      <p style="margin:0;font-size:13px;color:#9ca3af;">{EscapeHtml(expiry)}</p>
                    </td></tr>

                    <tr><td style="padding:20px 40px;background:#f9fafb;border-top:1px solid #e5e7eb;">
                      <p style="margin:0;font-size:12px;color:#6b7280;">
                        Velocity Marketing Suite &middot;
                        <a href="https://velocity.gabriels.net" style="color:{Primary};text-decoration:none;">velocity.gabriels.net</a>
                      </p>
                    </td></tr>

                  </table>
                </td></tr>
              </table>
            </body>
            </html>
            """;
    }

    private static string EscapeHtml(string s) =>
        s.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;").Replace("\"", "&quot;");
}
