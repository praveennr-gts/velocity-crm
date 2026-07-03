using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.DomainSsl;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/domain-ssl")]
[Authorize]
[Produces("application/json")]
public class DomainSslController(IDomainSslRepository repo) : ApiControllerBase
{
    private string UserType =>
        User.FindFirst("user_type")?.Value ?? "agent";

    private Guid? SubjectId =>
        Guid.TryParse(User.FindFirst("sub")?.Value, out var g) ? g : null;

    private IActionResult BrokerOnly() =>
        StatusCode(403, new { status = false, message = "This endpoint is available for broker accounts only." });

    // ── GET /api/website-studio/domain-ssl ────────────────────────────────────────

    [HttpGet]
    public async Task<IActionResult> GetDomain()
    {
        if (UserType == "broker")
        {
            var domain = await repo.GetBrokerDomainAsync(OrgId);
            return Ok(new { status = true, data = new { Domain = domain } });
        }

        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        var agentDomain = await repo.GetAgentDomainAsync(uid.Value);
        return Ok(new { status = true, data = new { Domain = agentDomain } });
    }

    // ── PUT /api/website-studio/domain-ssl ────────────────────────────────────────

    [HttpPut]
    public async Task<IActionResult> SaveDomain([FromBody] SaveBrokerDomainRequest req)
    {
        if (UserType == "broker")
        {
            await repo.SaveBrokerDomainAsync(OrgId, req);
            return Ok(new { status = true });
        }

        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        var agentReq = new SaveAgentDomainRequest(req.DomainName, req.IsOwnDomain);
        await repo.SaveAgentDomainAsync(uid.Value, agentReq);
        return Ok(new { status = true });
    }

    // ── GET /api/website-studio/domain-ssl/status ─────────────────────────────────

    [HttpGet("status")]
    public async Task<IActionResult> GetDomainStatus()
    {
        if (UserType == "broker")
        {
            var d = await repo.GetBrokerDomainAsync(OrgId);
            return Ok(new
            {
                status = true,
                data = new
                {
                    HasCustomDomain = !string.IsNullOrEmpty(d?.DomainName),
                    DomainName      = d?.DomainName,
                    IsOwnDomain     = d?.IsOwnDomain ?? false,
                    IsSslEnabled    = d?.IsSslEnabled ?? false,
                    IsSslAdded      = d?.IsSslAdded ?? false
                }
            });
        }

        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        var d2 = await repo.GetAgentDomainAsync(uid.Value);
        return Ok(new
        {
            status = true,
            data = new
            {
                HasCustomDomain = !string.IsNullOrEmpty(d2?.DomainName),
                DomainName      = d2?.DomainName,
                IsOwnDomain     = d2?.IsOwnDomain ?? false,
                HasSslCert      = d2?.HasSslCert ?? false,
                ProcessStatus   = d2?.ProcessStatus ?? 0
            }
        });
    }

    // ── GET /api/website-studio/domain-ssl/ssl/status ─────────────────────────────

    [HttpGet("ssl/status")]
    public async Task<IActionResult> GetSslStatus()
    {
        if (UserType == "broker")
        {
            var ticket = await repo.GetBrokerSslStatusAsync(OrgId);
            return Ok(new { status = true, data = new { SslTicket = ticket } });
        }

        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        var agentTicket = await repo.GetAgentSslStatusAsync(uid.Value);
        return Ok(new { status = true, data = new { SslTicket = agentTicket } });
    }

    // ── GET /api/website-studio/domain-ssl/ssl/is-added ───────────────────────────

    [HttpGet("ssl/is-added")]
    public async Task<IActionResult> GetSslIsAdded()
    {
        if (UserType != "broker") return BrokerOnly();
        var d = await repo.GetBrokerDomainAsync(OrgId);
        return Ok(new { status = true, data = new { IsSslAdded = d?.IsSslAdded ?? false } });
    }

    // ── PUT /api/website-studio/domain-ssl/ssl/certificate ────────────────────────

    [HttpPut("ssl/certificate")]
    public async Task<IActionResult> SetSslCertificate([FromBody] SetBrokerSslCertificateRequest req)
    {
        if (UserType != "broker") return BrokerOnly();
        await repo.SetBrokerSslCertificateAsync(OrgId, req.IsSslAdded, req.IsSslEnabled);
        return Ok(new { status = true });
    }
}
