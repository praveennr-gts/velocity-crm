using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.SeoGoogle;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/seo-google")]
[Authorize]
[Produces("application/json")]
public class SeoGoogleController(ISeoGoogleRepository repo) : ApiControllerBase
{
    private string UserType =>
        User.FindFirst("user_type")?.Value ?? "agent";

    private Guid? SubjectId =>
        Guid.TryParse(User.FindFirst("sub")?.Value, out var g) ? g : null;

    private IActionResult BrokerOnly() =>
        StatusCode(403, new { status = false, message = "This endpoint is available for broker accounts only." });

    // ── GET /api/website-studio/seo-google ────────────────────────────────────────

    [HttpGet]
    public async Task<IActionResult> GetSeo()
    {
        if (UserType == "broker")
        {
            var result = await repo.GetBrokerSeoAsync(OrgId);
            return Ok(new { status = true, data = new { DefaultSeo = result.DefaultSeo, CustomSeo = result.CustomSeo } });
        }

        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        var agentResult = await repo.GetAgentSeoAsync(uid.Value);
        return Ok(new { status = true, data = new { DefaultSeo = agentResult.DefaultSeo, CustomSeo = agentResult.CustomSeo } });
    }

    // ── PUT /api/website-studio/seo-google ────────────────────────────────────────

    [HttpPut]
    public async Task<IActionResult> SaveSeo([FromBody] SaveBrokerSeoRequest req)
    {
        if (UserType == "broker")
        {
            await repo.SaveBrokerSeoAsync(OrgId, req);
            return Ok(new { status = true });
        }

        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        var agentReq = new SaveAgentSeoRequest
        {
            HomePageTitle             = req.HomePageTitle,
            HomePageDescription       = req.HomePageDescription,
            SearchResultsTitle        = req.SearchResultsTitle,
            SearchResultsDescription  = req.SearchResultsDescription,
            ListingDetailsTitle       = req.ListingDetailsTitle,
            ListingDetailsDescription = req.ListingDetailsDescription,
            AgentProfileTitle         = req.AgentProfileTitle,
            AgentProfileDescription   = req.AgentProfileDescription
        };
        await repo.SaveAgentSeoAsync(uid.Value, agentReq);
        return Ok(new { status = true });
    }

    // ── GET /api/website-studio/seo-google/google ─────────────────────────────────

    [HttpGet("google")]
    public async Task<IActionResult> GetGoogle()
    {
        if (UserType != "broker") return BrokerOnly();
        var settings = await repo.GetGoogleSettingsAsync(OrgId);
        return Ok(new { status = true, data = new { Google = settings } });
    }

    // ── PUT /api/website-studio/seo-google/google ─────────────────────────────────

    [HttpPut("google")]
    public async Task<IActionResult> SaveGoogle([FromBody] SaveGoogleSettingsRequest req)
    {
        if (UserType != "broker") return BrokerOnly();
        await repo.SaveGoogleSettingsAsync(OrgId, req);
        return Ok(new { status = true });
    }
}
