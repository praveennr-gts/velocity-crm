using Dapper;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Api.Requests.Email;
using VelocityCRM.Core.Email;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

[Route("api/email")]
public class EmailOutboxController(
    IEmailOutboxRepository outbox,
    IEmailSignatureRepository signatures,
    DbConnectionFactory factory)
    : ApiControllerBase
{
    private static readonly HashSet<string> ValidTransports = ["sendgrid", "smtp"];

    /// <summary>Enqueue an agent-sent email. Returns immediately with {id, status: "queued"}.</summary>
    [HttpPost("send")]
    [ProducesResponseType(typeof(object), StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Send([FromBody] SendEmailRequest req)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        var transport = req.Transport?.ToLowerInvariant() ?? "sendgrid";
        if (!ValidTransports.Contains(transport))
            return BadRequest(new { error = $"Invalid transport '{transport}'. Must be 'sendgrid' or 'smtp'." });

        // Verify contact belongs to this org (if provided)
        if (req.ContactId.HasValue)
        {
            using var conn = factory.Create();
            conn.Open();
            var exists = await conn.ExecuteScalarAsync<bool>(
                "SELECT 1 FROM public.contacts WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL",
                new { Id = req.ContactId.Value, OrgId });
            if (!exists) return BadRequest(new { error = "Contact not found or does not belong to your organisation." });
        }

        // Resolve agent's email for Reply-To
        using var replyConn = factory.Create();
        replyConn.Open();
        var agentEmail = await replyConn.ExecuteScalarAsync<string>(
            "SELECT email FROM public.app_user WHERE id = @Id",
            new { Id = AgentId }) ?? string.Empty;

        var row = await outbox.EnqueueAsync(
            orgId:        OrgId,
            agentId:      AgentId,
            contactId:    req.ContactId,
            toAddress:    req.ToAddress,
            replyTo:      agentEmail,
            subject:      req.Subject,
            bodyHtml:     req.BodyHtml,
            bodyText:     req.BodyText,
            cc:           req.Cc  ?? [],
            bcc:          req.Bcc ?? [],
            transport:    transport,
            smtpConfigId: null);

        return Accepted(new { row.Id, row.Status, row.CreatedAt });
    }

    /// <summary>List the agent's outbox with optional filters.</summary>
    [HttpGet("outbox")]
    [ProducesResponseType(typeof(object), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? status,
        [FromQuery] Guid?   contactId,
        [FromQuery] int     page  = 1,
        [FromQuery] int     limit = 25)
    {
        limit = Math.Clamp(limit, 1, 100);
        page  = Math.Max(page, 1);

        var (items, total) = await outbox.ListAsync(OrgId, AgentId, status, contactId, page, limit);
        return Ok(new { items, total, page, limit });
    }

    /// <summary>Cancel a queued email. Only valid when status = 'queued'.</summary>
    [HttpDelete("outbox/{id:guid}")]
    [ProducesResponseType(typeof(object), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Cancel(Guid id)
    {
        var row = await outbox.GetAsync(id, OrgId, AgentId);
        if (row is null) return NotFound();
        if (row.Status != "queued")
            return Conflict(new { error = $"Cannot cancel — email is already '{row.Status}'." });

        var cancelled = await outbox.CancelAsync(id, OrgId, AgentId);
        return cancelled
            ? Ok(new { id, status = "cancelled" })
            : Conflict(new { error = "Email could not be cancelled (may have just been picked up for sending)." });
    }

    /// <summary>Returns the agent's saved email signature (null if not set).</summary>
    [HttpGet("signature")]
    [ProducesResponseType(typeof(object), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetSignature()
    {
        var signature = await signatures.GetAsync(AgentId);
        return Ok(new { signature });
    }

    /// <summary>Persists the agent's email signature. Pass null to clear it.</summary>
    [HttpPut("signature")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SetSignature([FromBody] SetSignatureRequest req)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        // Guard against unreasonably large signatures (100 KB should be more than enough).
        if (req.Signature is { Length: > 102_400 })
            return BadRequest(new { error = "Signature exceeds the maximum allowed size." });

        await signatures.SetAsync(AgentId, req.Signature);
        return NoContent();
    }
}
