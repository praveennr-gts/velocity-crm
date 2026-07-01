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
    // ── JWT claim helpers ─────────────────────────────────────────────────────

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

    // ── GET /api/agent-website/config ─────────────────────────────────────────

    [HttpGet("config")]
    public async Task<IActionResult> GetConfig()
    {
        if (IdAppUser is not { } id) return MissingUser();
        if (IdAgent   is not { } agentId) return MissingAgent();

        var config = await repo.GetConfigAsync(id, agentId);
        return Ok(new { status = true, data = config });
    }

    // ── GET /api/agent-website/activation ────────────────────────────────────

    [HttpGet("activation")]
    public async Task<IActionResult> GetActivationStatus()
    {
        if (IdAgent is not { } agentId) return MissingAgent();

        var status = await repo.GetActivationStatusAsync(agentId);
        return Ok(new { status = true, data = status });
    }

    // ── POST /api/agent-website/activation ───────────────────────────────────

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

    // ── DELETE /api/agent-website/activation ─────────────────────────────────

    [HttpDelete("activation")]
    public async Task<IActionResult> Deactivate()
    {
        if (IdAgent is not { } agentId) return MissingAgent();

        await repo.DeactivateAsync(agentId);
        return Ok(new { status = true });
    }

    // ── GET /api/agent-website/plan ───────────────────────────────────────────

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

    // ── GET /api/agent-website/templates ─────────────────────────────────────

    [HttpGet("templates")]
    public async Task<IActionResult> GetTemplates()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var templates = await repo.GetTemplatesAsync(id);
        return Ok(new { status = true, data = new { HomePageTemplates = templates } });
    }

    // ── GET /api/agent-website/templates/active ───────────────────────────────

    [HttpGet("templates/active")]
    public async Task<IActionResult> GetActiveTemplate()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var template = await repo.GetActiveTemplateAsync(id);
        return Ok(new { status = true, data = template });
    }

    // ── GET /api/agent-website/templates/{templateId} ─────────────────────────

    [HttpGet("templates/{templateId:int}")]
    public async Task<IActionResult> GetTemplateById(int templateId)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var template = await repo.GetTemplateByIdAsync(id, templateId);
        if (template is null)
            return NotFound(new { status = false, message = "Template not found." });

        return Ok(new { status = true, data = template });
    }

    // ── POST /api/agent-website/templates ────────────────────────────────────

    [HttpPost("templates")]
    public async Task<IActionResult> CreateTemplate([FromBody] SaveAgentTemplateRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var newId = await repo.SaveTemplateAsync(id, req);
        return CreatedAtAction(nameof(GetTemplateById), new { templateId = newId },
            new { status = true, data = new { TemplateId = newId } });
    }

    // ── PUT /api/agent-website/templates/{templateId} ────────────────────────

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

    // ── POST /api/agent-website/templates/{templateId}/activate ──────────────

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

    // ── DELETE /api/agent-website/templates/{templateId} ─────────────────────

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

    // ── GET /api/agent-website/publish/status ────────────────────────────────

    [HttpGet("publish/status")]
    public async Task<IActionResult> GetPublishStatus()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var publishStatus = await repo.GetPublishStatusAsync(id);
        return Ok(new { status = true, data = publishStatus });
    }

    // ── POST /api/agent-website/publish ──────────────────────────────────────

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

    // ── GET /api/agent-website/carousel/slides[?type=] ───────────────────────
    // Returns combined { Slides, DisplayOption }

    [HttpGet("carousel/slides")]
    public async Task<IActionResult> GetCarouselSlides([FromQuery] string? type)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var slides        = await repo.GetCarouselSlidesAsync(id, type);
        var displayOption = await repo.GetCarouselDisplayOptionAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slides = slides, DisplayOption = displayOption }));
    }

    // ── POST /api/agent-website/carousel/slides ───────────────────────────────

    [HttpPost("carousel/slides")]
    public async Task<IActionResult> CreateCarouselSlide([FromBody] SaveSlideRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var newId = await repo.CreateCarouselSlideAsync(id, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = newId }));
    }

    // ── GET /api/agent-website/carousel/slides/{slideId:guid} ────────────────

    [HttpGet("carousel/slides/{slideId:guid}")]
    public async Task<IActionResult> GetCarouselSlide(Guid slideId)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var slide = await repo.GetCarouselSlideByIdAsync(id, slideId);
        if (slide is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slide = slide }));
    }

    // ── PUT /api/agent-website/carousel/slides/{slideId:guid} ────────────────

    [HttpPut("carousel/slides/{slideId:guid}")]
    public async Task<IActionResult> UpdateCarouselSlide(Guid slideId, [FromBody] SaveSlideRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var existing = await repo.GetCarouselSlideByIdAsync(id, slideId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        await repo.UpdateCarouselSlideAsync(id, slideId, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = slideId }));
    }

    // ── DELETE /api/agent-website/carousel/slides/{slideId:guid} ─────────────

    [HttpDelete("carousel/slides/{slideId:guid}")]
    public async Task<IActionResult> DeleteCarouselSlide(Guid slideId)
    {
        if (IdAppUser is not { } id) return MissingUser();

        var existing = await repo.GetCarouselSlideByIdAsync(id, slideId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        await repo.DeleteCarouselSlideAsync(id, slideId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = slideId }));
    }

    // ── PUT /api/agent-website/carousel/slides/activate ──────────────────────

    [HttpPut("carousel/slides/activate")]
    public async Task<IActionResult> ActivateCarouselSlides([FromBody] SlideActivationRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();

        await repo.ActivateCarouselSlidesAsync(id, req.Type, active: true);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/agent-website/carousel/slides/deactivate ────────────────────

    [HttpPut("carousel/slides/deactivate")]
    public async Task<IActionResult> DeactivateCarouselSlides([FromBody] SlideActivationRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();

        await repo.ActivateCarouselSlidesAsync(id, req.Type, active: false);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/agent-website/carousel/slides/order ─────────────────────────

    [HttpPut("carousel/slides/order")]
    public async Task<IActionResult> ReorderCarouselSlides([FromBody] SlideOrderItem order)
    {
        if (IdAppUser is not { } id) return MissingUser();

        await repo.ReorderCarouselSlidesAsync(id, order);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/agent-website/carousel/display ───────────────────────────────

    [HttpGet("carousel/display")]
    public async Task<IActionResult> GetCarouselDisplay()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var opt = await repo.GetCarouselDisplayOptionAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Display = opt }));
    }

    // ── PUT /api/agent-website/carousel/display ───────────────────────────────

    [HttpPut("carousel/display")]
    public async Task<IActionResult> SaveCarouselDisplay([FromBody] CarouselDisplayOption opt)
    {
        if (IdAppUser is not { } id) return MissingUser();

        await repo.SaveCarouselDisplayOptionAsync(id, opt);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/agent-website/carousel/auto-activate ────────────────────────

    [HttpGet("carousel/auto-activate")]
    public async Task<IActionResult> GetAutoActivate()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var opt = await repo.GetCarouselDisplayOptionAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { AutoActivate = opt?.AutoActivate ?? false }));
    }

    // ── PUT /api/agent-website/carousel/auto-activate/enable ─────────────────

    [HttpPut("carousel/auto-activate/enable")]
    public async Task<IActionResult> EnableAutoActivate()
    {
        if (IdAppUser is not { } id) return MissingUser();

        await repo.SetAutoActivateAsync(id, true);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/agent-website/carousel/auto-activate/disable ────────────────

    [HttpPut("carousel/auto-activate/disable")]
    public async Task<IActionResult> DisableAutoActivate()
    {
        if (IdAppUser is not { } id) return MissingUser();

        await repo.SetAutoActivateAsync(id, false);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/agent-website/carousel/new-listings ─────────────────────────

    [HttpGet("carousel/new-listings")]
    public async Task<IActionResult> GetHasNewListings()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var settings = await repo.GetCarouselSettingsAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { HasNewListingsBeenAdded = settings?.HasNewListingsBeenAdded ?? false }));
    }

    // ── PUT /api/agent-website/carousel/new-listings ─────────────────────────

    [HttpPut("carousel/new-listings")]
    public async Task<IActionResult> SetHasNewListings([FromBody] SetHasNewListingsRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();

        await repo.SetHasNewListingsBeenAddedAsync(id, req.HasNewListingsBeenAdded);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── POST /api/agent-website/carousel/check-feed ───────────────────────────

    [HttpPost("carousel/check-feed")]
    public async Task<IActionResult> CheckNewFeedListings()
    {
        if (IdAppUser is not { } id) return MissingUser();

        var settings = await repo.GetCarouselSettingsAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new
        {
            FeedListingIds          = settings?.FeedListingIds,
            HasNewListingsBeenAdded = settings?.HasNewListingsBeenAdded ?? false
        }));
    }
}
