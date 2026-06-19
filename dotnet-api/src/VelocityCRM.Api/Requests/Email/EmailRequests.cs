using System.ComponentModel.DataAnnotations;

namespace VelocityCRM.Api.Requests.Email;

public record SendEmailRequest(
    Guid?     ContactId,
    [Required, EmailAddress] string ToAddress,
    [Required, MinLength(1)]  string Subject,
    [Required, MinLength(1)]  string BodyHtml,
    string?   BodyText,
    string[]? Cc,
    string[]? Bcc,
    string    Transport = "sendgrid"
);
