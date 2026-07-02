using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Core.AgentWebsite;
using VelocityCRM.Core.WebsiteStudio;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/carousel")]
[Authorize]
[Produces("application/json")]
public class CarouselController(
    IWebsiteStudioRepository brokerRepo,
    IAgentWebsiteRepository  agentRepo,
    DbConnectionFactory      pgDb) : ControllerBase
{
    // ── JWT claim helpers ─────────────────────────────────────────────────────

    private string UserType  => User.FindFirst("user_type")?.Value ?? "agent";
    private bool   IsBroker  => UserType == "broker";
    private Guid?  OrgId     => Guid.TryParse(User.FindFirst("org_id")?.Value, out var g) ? g : null;
    private int?   IdAppUser => int.TryParse(User.FindFirst("id_app_user")?.Value, out var i) && i > 0 ? i : null;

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

    // ── GET /api/website-studio/carousel/slides[?type=] ──────────────────────
    // Returns combined { Slides, DisplayOption }

    [HttpGet("slides")]
    public async Task<IActionResult> GetCarouselSlides([FromQuery] string? type)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var slides  = await brokerRepo.GetCarouselSlidesAsync(orgId, type);
            var display = await brokerRepo.GetCarouselDisplayOptionAsync(orgId);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slides = slides, DisplayOption = display }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentSlides  = await agentRepo.GetCarouselSlidesAsync(id, type);
        var agentDisplay = await agentRepo.GetCarouselDisplayOptionAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slides = agentSlides, DisplayOption = agentDisplay }));
    }

    // ── POST /api/website-studio/carousel/slides ──────────────────────────────

    [HttpPost("slides")]
    public async Task<IActionResult> CreateCarouselSlide([FromBody] SaveSlideRequest req)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var newId = await brokerRepo.CreateCarouselSlideAsync(orgId, req);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = newId }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentNewId = await agentRepo.CreateCarouselSlideAsync(id, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = agentNewId }));
    }

    // ── GET /api/website-studio/carousel/slides/{slideId:guid} ───────────────

    [HttpGet("slides/{slideId:guid}")]
    public async Task<IActionResult> GetCarouselSlide(Guid slideId)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var slide = await brokerRepo.GetCarouselSlideByIdAsync(orgId, slideId);
            if (slide is null) return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slide = slide }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentSlide = await agentRepo.GetCarouselSlideByIdAsync(id, slideId);
        if (agentSlide is null) return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slide = agentSlide }));
    }

    // ── PUT /api/website-studio/carousel/slides/{slideId:guid} ───────────────

    [HttpPut("slides/{slideId:guid}")]
    public async Task<IActionResult> UpdateCarouselSlide(Guid slideId, [FromBody] SaveSlideRequest req)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var existing = await brokerRepo.GetCarouselSlideByIdAsync(orgId, slideId);
            if (existing is null) return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));
            await brokerRepo.UpdateCarouselSlideAsync(orgId, slideId, req);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = slideId }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentExisting = await agentRepo.GetCarouselSlideByIdAsync(id, slideId);
        if (agentExisting is null) return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));
        await agentRepo.UpdateCarouselSlideAsync(id, slideId, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = slideId }));
    }

    // ── DELETE /api/website-studio/carousel/slides/{slideId:guid} ────────────

    [HttpDelete("slides/{slideId:guid}")]
    public async Task<IActionResult> DeleteCarouselSlide(Guid slideId)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var existing = await brokerRepo.GetCarouselSlideByIdAsync(orgId, slideId);
            if (existing is null) return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));
            await brokerRepo.DeleteCarouselSlideAsync(orgId, slideId);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = slideId }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentExisting = await agentRepo.GetCarouselSlideByIdAsync(id, slideId);
        if (agentExisting is null) return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));
        await agentRepo.DeleteCarouselSlideAsync(id, slideId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = slideId }));
    }

    // ── PUT /api/website-studio/carousel/slides/activate ─────────────────────

    [HttpPut("slides/activate")]
    public async Task<IActionResult> ActivateCarouselSlides([FromBody] SlideActivationRequest req)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            await brokerRepo.ActivateCarouselSlidesAsync(orgId, req.Type, active: true);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        await agentRepo.ActivateCarouselSlidesAsync(id, req.Type, active: true);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/carousel/slides/deactivate ───────────────────

    [HttpPut("slides/deactivate")]
    public async Task<IActionResult> DeactivateCarouselSlides([FromBody] SlideActivationRequest req)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            await brokerRepo.ActivateCarouselSlidesAsync(orgId, req.Type, active: false);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        await agentRepo.ActivateCarouselSlidesAsync(id, req.Type, active: false);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/carousel/slides/order ────────────────────────

    [HttpPut("slides/order")]
    public async Task<IActionResult> ReorderCarouselSlides([FromBody] SlideOrderItem order)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            await brokerRepo.ReorderCarouselSlidesAsync(orgId, order);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        await agentRepo.ReorderCarouselSlidesAsync(id, order);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/carousel/display ──────────────────────────────

    [HttpGet("display")]
    public async Task<IActionResult> GetCarouselDisplay()
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var opt = await brokerRepo.GetCarouselDisplayOptionAsync(orgId);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { Display = opt }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentOpt = await agentRepo.GetCarouselDisplayOptionAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Display = agentOpt }));
    }

    // ── PUT /api/website-studio/carousel/display ──────────────────────────────

    [HttpPut("display")]
    public async Task<IActionResult> SaveCarouselDisplay([FromBody] CarouselDisplayOption opt)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            await brokerRepo.SaveCarouselDisplayOptionAsync(orgId, opt);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        await agentRepo.SaveCarouselDisplayOptionAsync(id, opt);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/carousel/auto-activate ───────────────────────

    [HttpGet("auto-activate")]
    public async Task<IActionResult> GetAutoActivate()
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var opt = await brokerRepo.GetCarouselDisplayOptionAsync(orgId);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { AutoActivate = opt?.AutoActivate ?? false }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentOpt = await agentRepo.GetCarouselDisplayOptionAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { AutoActivate = agentOpt?.AutoActivate ?? false }));
    }

    // ── PUT /api/website-studio/carousel/auto-activate/enable ────────────────

    [HttpPut("auto-activate/enable")]
    public async Task<IActionResult> EnableAutoActivate()
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            await brokerRepo.SetAutoActivateAsync(orgId, true);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        await agentRepo.SetAutoActivateAsync(id, true);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/carousel/auto-activate/disable ───────────────

    [HttpPut("auto-activate/disable")]
    public async Task<IActionResult> DisableAutoActivate()
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            await brokerRepo.SetAutoActivateAsync(orgId, false);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        await agentRepo.SetAutoActivateAsync(id, false);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/carousel/new-listings ────────────────────────

    [HttpGet("new-listings")]
    public async Task<IActionResult> GetHasNewListings()
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var settings = await brokerRepo.GetCarouselSettingsAsync(orgId);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { HasNewListingsBeenAdded = settings?.HasNewListingsBeenAdded ?? false }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentSettings = await agentRepo.GetCarouselSettingsAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { HasNewListingsBeenAdded = agentSettings?.HasNewListingsBeenAdded ?? false }));
    }

    // ── PUT /api/website-studio/carousel/new-listings ────────────────────────

    [HttpPut("new-listings")]
    public async Task<IActionResult> SetHasNewListings([FromBody] SetHasNewListingsRequest req)
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            await brokerRepo.SetHasNewListingsBeenAddedAsync(orgId, req.HasNewListingsBeenAdded);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        await agentRepo.SetHasNewListingsBeenAddedAsync(id, req.HasNewListingsBeenAdded);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── POST /api/website-studio/carousel/check-feed ─────────────────────────

    [HttpPost("check-feed")]
    public async Task<IActionResult> CheckNewFeedListings()
    {
        if (IsBroker)
        {
            if (OrgId is not { } orgId)
                return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));
            var settings = await brokerRepo.GetCarouselSettingsAsync(orgId);
            return Ok(WebsiteStudioEnvelope<object>.Ok(new
            {
                FeedListingIds          = settings?.FeedListingIds,
                HasNewListingsBeenAdded = settings?.HasNewListingsBeenAdded ?? false
            }));
        }
        if (IdAppUser is not { } id)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing id_app_user claim."));
        var agentSettings = await agentRepo.GetCarouselSettingsAsync(id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new
        {
            FeedListingIds          = agentSettings?.FeedListingIds,
            HasNewListingsBeenAdded = agentSettings?.HasNewListingsBeenAdded ?? false
        }));
    }

    // ── GET /api/website-studio/carousel/videos/locations (broker only) ───────

    [HttpGet("videos/locations")]
    public async Task<IActionResult> GetVideoLocations()
    {
        if (!IsBroker)
            return StatusCode(403, WebsiteStudioEnvelope<object>.Fail("Video locations are not available for agent websites."));

        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var idAccountGroup = await brokerRepo.GetIdAccountGroupAsync(idWebsite);
        if (idAccountGroup is null)
            return BadRequest(WebsiteStudioEnvelope<object>.Fail(
                "Could not resolve account group for website " + idWebsite + "."));

        var locations = await brokerRepo.GetVideoLocationsAsync(idAccountGroup.Value);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Locations = locations }));
    }

    // ── GET /api/website-studio/carousel/videos/locations/{regionId}/slides (broker only)

    [HttpGet("videos/locations/{regionId:int}/slides")]
    public async Task<IActionResult> GetVideoSlidesByRegion(int regionId)
    {
        if (!IsBroker)
            return StatusCode(403, WebsiteStudioEnvelope<object>.Fail("Video slides are not available for agent websites."));

        var (_, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var slides = await brokerRepo.GetVideoSlidesByRegionAsync(regionId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { VideoSlides = slides }));
    }
}
