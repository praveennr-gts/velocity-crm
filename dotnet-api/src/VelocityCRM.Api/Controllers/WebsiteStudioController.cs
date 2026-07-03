using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio")]
[Authorize]
[Produces("application/json")]
public class WebsiteStudioController(
    IWebsiteStudioRepository repo,
    DbConnectionFactory       pgDb) : ControllerBase
{
    // ── IdWebsite resolver ──────────────────────────────────────────────────

    private Guid? OrgId =>
        Guid.TryParse(User.FindFirst("org_id")?.Value, out var g) ? g : null;

    private async Task<(int IdWebsite, IActionResult? Error)> ResolveIdWebsiteAsync()
    {
        if (OrgId is not { } orgId)
            return (0, Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim.")));

        using var pg = pgDb.Create();
        var idWebsite = await pg.ExecuteScalarAsync<int?>(
            "SELECT legacy_id_website FROM organizations WHERE id = @orgId",
            new { orgId });

        if (idWebsite is null or 0)
            return (0, BadRequest(WebsiteStudioEnvelope<object>.Fail(
                "This organization is not yet linked to a legacy CRM website. " +
                "Set organizations.legacy_id_website for org " + orgId + ".")));

        return (idWebsite.Value, null);
    }

    // ── GET /api/website-studio/broker/publish/status ────────────────────────────

    [HttpGet("broker/publish/status")]
    public async Task<IActionResult> GetPublishStatus()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var status = await repo.GetPublishStatusAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { PublishStatus = status }));
    }

    // ── POST /api/website-studio/broker/publish/publish ──────────────────────────

    [HttpPost("broker/publish/publish")]
    public async Task<IActionResult> Publish()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.RecordPublishAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── POST /api/website-studio/broker/publish/launch ───────────────────────────

    [HttpPost("broker/publish/launch")]
    public async Task<IActionResult> Launch()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.RecordLaunchAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/publish/launch-info ───────────────────────

    [HttpGet("broker/publish/launch-info")]
    public async Task<IActionResult> GetLaunchInfo()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var info = await repo.GetLaunchInfoAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { LaunchInfo = info }));
    }

    // ── GET /api/website-studio/broker/publish/trial ──────────────────────────────

    [HttpGet("broker/publish/trial")]
    public async Task<IActionResult> GetTrialPeriod()
    {
        if (!int.TryParse(User.FindFirst("id_app_user")?.Value, out var idAppUser) || idAppUser == 0)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));

        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var trial = await repo.GetTrialPeriodAsync(idAppUser, idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Trial = trial }));
    }

    // ── PUT /api/website-studio/broker/publish/trial ──────────────────────────────

    [HttpPut("broker/publish/trial")]
    public async Task<IActionResult> SaveTrialPeriod([FromBody] SaveTrialPeriodRequest req)
    {
        if (!int.TryParse(User.FindFirst("id_app_user")?.Value, out var idAppUser) || idAppUser == 0)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));

        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveTrialPeriodAsync(idAppUser, idWebsite, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/setup-status ──────────────────────────────

    [HttpGet("broker/setup-status")]
    public async Task<IActionResult> GetSetupStatus()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var status = await repo.GetSetupStatusAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { SetupStatus = status }));
    }

    // ── PUT /api/website-studio/broker/setup-status ──────────────────────────────

    [HttpPut("broker/setup-status")]
    public async Task<IActionResult> MarkSetupCompleted([FromBody] BrokerSetupStatus req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.MarkSetupCompletedAsync(idWebsite, req.IsCompleted);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/address ────────────────────────────────────

    [HttpGet("broker/address")]
    public async Task<IActionResult> GetAddress()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var address = await repo.GetAddressAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Address = address }));
    }

    // ── PUT /api/website-studio/broker/address ────────────────────────────────────

    [HttpPut("broker/address")]
    public async Task<IActionResult> SaveAddress([FromBody] BrokerAddress req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveAddressAsync(idWebsite, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }
}
