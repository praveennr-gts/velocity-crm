using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Navigation;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/navigation")]
[Authorize]
[Produces("application/json")]
public class NavigationController(INavigationRepository repo) : ApiControllerBase
{
    private string UserType =>
        User.FindFirst("user_type")?.Value ?? "agent";

    private Guid? SubjectId =>
        Guid.TryParse(User.FindFirst("sub")?.Value, out var g) ? g : null;

    private (Guid? OrgId, Guid? AppUserId, string WebsiteType, IActionResult? Err) Resolve()
    {
        if (UserType == "broker")
            return (OrgId, null, "broker", null);

        var uid = SubjectId;
        if (uid is null)
            return (null, null, "agent",
                Unauthorized(new { status = false, message = "Missing user identity." }));

        return (null, uid, "agent", null);
    }

    // ── GET /api/website-studio/navigation ───────────────────────────────────────

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var nav = await repo.GetAsync(orgId, appUserId, wt);
        return Ok(new { status = true, data = new { Navigation = nav } });
    }

    // ── PUT /api/website-studio/navigation ───────────────────────────────────────

    [HttpPut]
    public async Task<IActionResult> SavePages([FromBody] SaveNavigationRequest req)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        await repo.SavePagesAsync(orgId, appUserId, wt, req.CurrentPages);
        return Ok(new { status = true });
    }

    // ── PUT /api/website-studio/navigation/service-areas ─────────────────────────

    [HttpPut("service-areas")]
    public async Task<IActionResult> SetServiceAreasValid([FromBody] SetServiceAreasValidRequest req)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        await repo.SetServiceAreasValidAsync(orgId, appUserId, wt, req.AreServiceAreaNodesValid);
        return Ok(new { status = true });
    }
}
