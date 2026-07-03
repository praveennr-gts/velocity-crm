using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.HomepageDesigner;
using VelocityCRM.Core.WebsiteStudio;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/homepage-designer")]
[Authorize]
[Produces("application/json")]
public class HomepageDesignerController(IHomepageDesignerRepository repo) : ApiControllerBase
{
    private IActionResult BrokerOnly() =>
        StatusCode(403, new { status = false, message = "This endpoint is available for broker accounts only." });

    private string UserType =>
        User.FindFirst("user_type")?.Value ?? "agent";

    // ── GET /api/website-studio/homepage-designer/setup-status ───────────────

    [HttpGet("setup-status")]
    public async Task<IActionResult> GetSetupStatus()
    {
        if (UserType != "broker") return BrokerOnly();
        var status = await repo.GetSetupStatusAsync(OrgId);
        return Ok(new { status = true, data = new { SetupStatus = status } });
    }

    // ── PUT /api/website-studio/homepage-designer/setup-status ───────────────

    [HttpPut("setup-status")]
    public async Task<IActionResult> MarkSetupCompleted([FromBody] MarkSetupCompletedRequest req)
    {
        if (UserType != "broker") return BrokerOnly();
        await repo.MarkSetupCompletedAsync(OrgId, req.IsCompleted);
        return Ok(new { status = true });
    }

    // ── GET /api/website-studio/homepage-designer/address ────────────────────

    [HttpGet("address")]
    public async Task<IActionResult> GetAddress()
    {
        if (UserType != "broker") return BrokerOnly();
        var address = await repo.GetAddressAsync(OrgId);
        return Ok(new { status = true, data = new { Address = address } });
    }

    // ── PUT /api/website-studio/homepage-designer/address ────────────────────

    [HttpPut("address")]
    public async Task<IActionResult> SaveAddress([FromBody] SaveBrokerAddressRequest req)
    {
        if (UserType != "broker") return BrokerOnly();
        await repo.SaveAddressAsync(OrgId, req);
        return Ok(new { status = true });
    }
}
