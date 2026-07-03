using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;
using VelocityCRM.Core.PublishFlow;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/publish")]
[Authorize]
[Produces("application/json")]
public class PublishFlowController(IPublishFlowRepository repo) : ControllerBase
{
    private string? UserType  => User.FindFirst("user_type")?.Value;
    private Guid?   OrgId     => Guid.TryParse(User.FindFirst("org_id")?.Value, out var g) ? g : null;
    private Guid?   SubjectId => Guid.TryParse(User.FindFirst(ClaimTypes.NameIdentifier)?.Value, out var g) ? g : null;
    private string? IdAgent   => User.FindFirst("id_agent")?.Value is { Length: > 0 } v ? v : null;

    private bool IsBroker => string.Equals(UserType, "broker", StringComparison.OrdinalIgnoreCase);

    // ── GET /api/website-studio/publish/status ────────────────────────────────

    [HttpGet("status")]
    public async Task<IActionResult> GetPublishStatus()
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(new { status = false, message = "Missing org_id claim." });

            var result = await repo.GetBrokerPublishStatusAsync(orgId);
            return Ok(new { status = true, data = new { PublishStatus = result } });
        }
        else
        {
            if (SubjectId is not { } appUserId)
                return Unauthorized(new { status = false, message = "Missing or invalid sub claim." });

            var result = await repo.GetAgentPublishStatusAsync(appUserId);
            return Ok(new { status = true, data = new { PublishStatus = result } });
        }
    }

    // ── POST /api/website-studio/publish/publish ──────────────────────────────

    [HttpPost("publish")]
    public async Task<IActionResult> Publish()
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(new { status = false, message = "Missing org_id claim." });

            await repo.RecordBrokerPublishAsync(orgId);
            return Ok(new { status = true });
        }
        else
        {
            if (SubjectId is not { } appUserId)
                return Unauthorized(new { status = false, message = "Missing or invalid sub claim." });
            if (OrgId is not { } orgId)
                return Unauthorized(new { status = false, message = "Missing org_id claim." });

            var publishStatus = await repo.GetAgentPublishStatusAsync(appUserId);
            if (!publishStatus.PublishEnabled)
                return UnprocessableEntity(new { status = false, message =
                    "Agent website is not activated. Activate first before publishing." });

            await repo.RecordAgentPublishAsync(appUserId, orgId, IdAgent);
            return Ok(new { status = true });
        }
    }

    // ── POST /api/website-studio/publish/launch (broker only) ─────────────────

    [HttpPost("launch")]
    public async Task<IActionResult> Launch()
    {
        if (!IsBroker)
            return Forbid();

        if (OrgId is not { } orgId)
            return Unauthorized(new { status = false, message = "Missing org_id claim." });

        await repo.RecordBrokerLaunchAsync(orgId);
        return Ok(new { status = true });
    }

    // ── GET /api/website-studio/publish/launch-info (broker only) ────────────

    [HttpGet("launch-info")]
    public async Task<IActionResult> GetLaunchInfo()
    {
        if (!IsBroker)
            return Forbid();

        if (OrgId is not { } orgId)
            return Unauthorized(new { status = false, message = "Missing org_id claim." });

        var info = await repo.GetBrokerLaunchInfoAsync(orgId);
        return Ok(new { status = true, data = new { LaunchInfo = info } });
    }

    // ── GET /api/website-studio/publish/trial (broker only) ───────────────────

    [HttpGet("trial")]
    public async Task<IActionResult> GetTrialPeriod()
    {
        if (!IsBroker)
            return Forbid();

        if (OrgId is not { } orgId)
            return Unauthorized(new { status = false, message = "Missing org_id claim." });

        var trial = await repo.GetBrokerTrialPeriodAsync(orgId);
        return Ok(new { status = true, data = new { Trial = trial } });
    }

    // ── PUT /api/website-studio/publish/trial (broker only) ───────────────────

    [HttpPut("trial")]
    public async Task<IActionResult> SaveTrialPeriod([FromBody] SaveBrokerTrialPeriodRequest req)
    {
        if (!IsBroker)
            return Forbid();

        if (OrgId is not { } orgId)
            return Unauthorized(new { status = false, message = "Missing org_id claim." });
        if (SubjectId is not { } appUserId)
            return Unauthorized(new { status = false, message = "Missing or invalid sub claim." });

        await repo.SaveBrokerTrialPeriodAsync(orgId, appUserId, req);
        return Ok(new { status = true });
    }
}
