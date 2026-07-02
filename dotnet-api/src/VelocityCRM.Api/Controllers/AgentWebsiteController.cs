using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Core.AgentWebsite;
using VelocityCRM.Core.Payments;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/agent-website")]
[Authorize]
[Produces("application/json")]
public class AgentWebsiteController(
    IAgentWebsiteRepository repo,
    IStripeService           stripe,
    DbConnectionFactory      pgDb) : ControllerBase
{
    // â”€â”€ JWT claim helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    private int? IdAppUser =>
        int.TryParse(User.FindFirst("id_app_user")?.Value, out var i) && i > 0 ? i : null;

    private string? IdAgent =>
        User.FindFirst("id_agent")?.Value is { Length: > 0 } v ? v : null;

    private Guid? OrgId =>
        Guid.TryParse(User.FindFirst("org_id")?.Value, out var g) ? g : null;

    private IActionResult MissingUser() =>
        Unauthorized(new { status = false, message = "Missing or invalid id_app_user claim." });

    private IActionResult MissingAgent() =>
        Unauthorized(new { status = false, message = "Missing or invalid id_agent claim." });

    private async Task<(int IdWebsite, IActionResult? Error)> ResolveIdWebsiteAsync()
    {
        if (OrgId is not { } orgId)
            return (0, Unauthorized(new { status = false, message = "Missing org_id claim." }));

        using var pg = pgDb.Create();
        var idWebsite = await pg.ExecuteScalarAsync<int?>(
            "SELECT legacy_id_website FROM organizations WHERE id = @orgId",
            new { orgId });

        if (idWebsite is null or 0)
            return (0, BadRequest(new { status = false, message =
                "This organization is not yet linked to a legacy CRM website." }));

        return (idWebsite.Value, null);
    }

    // â”€â”€ GET /api/agent-website/config â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpGet("config")]
    public async Task<IActionResult> GetConfig()
    {
        if (IdAppUser is not { } id) return MissingUser();
        if (IdAgent   is not { } agentId) return MissingAgent();

        var config = await repo.GetConfigAsync(id, agentId);
        return Ok(new { status = true, data = config });
    }

    // â”€â”€ GET /api/agent-website/activation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpGet("activation")]
    public async Task<IActionResult> GetActivationStatus()
    {
        if (IdAgent is not { } agentId) return MissingAgent();

        var status = await repo.GetActivationStatusAsync(agentId);
        return Ok(new { status = true, data = status });
    }

    // â”€â”€ POST /api/agent-website/activation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpPost("activation")]
    public async Task<IActionResult> Activate()
    {
        if (IdAppUser is not { } id) return MissingUser();
        if (IdAgent   is not { } agentId) return MissingAgent();

        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.ActivateAsync(id, agentId, idWebsite);
        return Ok(new { status = true });
    }

    // â”€â”€ DELETE /api/agent-website/activation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpDelete("activation")]
    public async Task<IActionResult> Deactivate()
    {
        if (IdAgent is not { } agentId) return MissingAgent();

        await repo.DeactivateAsync(agentId);
        return Ok(new { status = true });
    }

    // â”€â”€ GET /api/agent-website/plan â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpGet("plan")]
    public async Task<IActionResult> GetPlan()
    {
        if (IdAppUser is not { } id) return MissingUser();
        if (IdAgent   is not { } agentId) return MissingAgent();

        var activation = await repo.GetActivationStatusAsync(agentId);
        var subs       = await stripe.GetActiveSubscriptionsAsync(id);

        var agentSub = subs.FirstOrDefault(s =>
            s.Status is "active" or "trialing");

        return Ok(new { status = true, data = new AgentWebsitePlan(
            IsActive:       activation?.IsActive ?? false,
            SubscriptionId: agentSub?.SubscriptionId,
            PlanName:       agentSub?.PriceId) });
    }

    // â”€â”€ GET /api/agent-website/templates â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpGet("templates")]
    public async Task<IActionResult> GetTemplates()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var templates = await repo.GetTemplatesAsync(id);
        return Ok(new { status = true, data = new { HomePageTemplates = templates } });
    }

    // â”€â”€ GET /api/agent-website/templates/active â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpGet("templates/active")]
    public async Task<IActionResult> GetActiveTemplate()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var template = await repo.GetActiveTemplateAsync(id);
        return Ok(new { status = true, data = template });
    }

    // â”€â”€ GET /api/agent-website/templates/{templateId} â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpGet("templates/{templateId:int}")]
    public async Task<IActionResult> GetTemplateById(int templateId)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var template = await repo.GetTemplateByIdAsync(id, templateId);
        if (template is null)
            return NotFound(new { status = false, message = "Template not found." });

        return Ok(new { status = true, data = template });
    }

    // â”€â”€ POST /api/agent-website/templates â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpPost("templates")]
    public async Task<IActionResult> CreateTemplate([FromBody] SaveAgentTemplateRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var newId = await repo.SaveTemplateAsync(id, req);
        return CreatedAtAction(nameof(GetTemplateById), new { templateId = newId },
            new { status = true, data = new { TemplateId = newId } });
    }

    // â”€â”€ PUT /api/agent-website/templates/{templateId} â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpPut("templates/{templateId:int}")]
    public async Task<IActionResult> UpdateTemplate(int templateId, [FromBody] SaveAgentTemplateRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var existing = await repo.GetTemplateByIdAsync(id, templateId);
        if (existing is null)
            return NotFound(new { status = false, message = "Template not found." });

        await repo.SaveTemplateAsync(id, req, templateId);
        return Ok(new { status = true });
    }

    // â”€â”€ POST /api/agent-website/templates/{templateId}/activate â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpPost("templates/{templateId:int}/activate")]
    public async Task<IActionResult> ActivateTemplate(int templateId)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var existing = await repo.GetTemplateByIdAsync(id, templateId);
        if (existing is null)
            return NotFound(new { status = false, message = "Template not found." });

        await repo.ActivateTemplateAsync(id, templateId);
        return Ok(new { status = true });
    }

    // â”€â”€ DELETE /api/agent-website/templates/{templateId} â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpDelete("templates/{templateId:int}")]
    public async Task<IActionResult> DeleteTemplate(int templateId)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var existing = await repo.GetTemplateByIdAsync(id, templateId);
        if (existing is null)
            return NotFound(new { status = false, message = "Template not found." });

        await repo.DeleteTemplateAsync(id, templateId);
        return Ok(new { status = true });
    }

    // â”€â”€ GET /api/agent-website/publish/status â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpGet("publish/status")]
    public async Task<IActionResult> GetPublishStatus()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var publishStatus = await repo.GetPublishStatusAsync(id);
        return Ok(new { status = true, data = publishStatus });
    }

    // â”€â”€ POST /api/agent-website/publish â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    [HttpPost("publish")]
    public async Task<IActionResult> Publish()
    {
        if (IdAppUser is not { } id) return MissingUser();
        if (IdAgent   is not { } agentId) return MissingAgent();

        var publishStatus = await repo.GetPublishStatusAsync(id);
        if (!publishStatus.PublishEnabled)
            return UnprocessableEntity(new { status = false, message =
                "Agent website is not activated. Activate first before publishing." });

        await repo.RecordPublishAsync(id, agentId);
        return Ok(new { status = true });
    }
}
