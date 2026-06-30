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

    // ── GET /api/website-studio/broker/homepage-templates ─────────────────────────────────

    [HttpGet("broker/homepage-templates")]
    public async Task<IActionResult> GetHomepageTemplates()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var templates = await repo.GetHomepageTemplatesAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { HomePageTemplates = templates }));
    }

    // ── GET /api/website-studio/broker/homepage-templates/{templateId} ───────────────────

    [HttpGet("broker/homepage-templates/{templateId:int}")]
    public async Task<IActionResult> GetHomepageTemplateById(int templateId)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var template = await repo.GetHomepageTemplateByIdAsync(idWebsite, templateId);
        if (template is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Template not found."));

        return Ok(WebsiteStudioEnvelope<object>.Ok(new { HomePageTemplate = template }));
    }

    // ── POST /api/website-studio/broker/homepage-templates ───────────────────────────────

    [HttpPost("broker/homepage-templates")]
    public async Task<IActionResult> CreateHomepageTemplate([FromBody] SaveHomepageTemplateRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var newId = await repo.SaveHomepageTemplateAsync(idWebsite, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { TemplateId = newId }));
    }

    // ── PUT /api/website-studio/broker/homepage-templates/{templateId} ───────────────────

    [HttpPut("broker/homepage-templates/{templateId:int}")]
    public async Task<IActionResult> UpdateHomepageTemplate(int templateId, [FromBody] SaveHomepageTemplateRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var existing = await repo.GetHomepageTemplateByIdAsync(idWebsite, templateId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Template not found."));

        await repo.SaveHomepageTemplateAsync(idWebsite, req, templateId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { TemplateId = templateId }));
    }

    // ── PUT /api/website-studio/broker/homepage-templates/{templateId}/activate

    [HttpPut("broker/homepage-templates/{templateId:int}/activate")]
    public async Task<IActionResult> ActivateHomepageTemplate(int templateId)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var existing = await repo.GetHomepageTemplateByIdAsync(idWebsite, templateId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Template not found."));

        await repo.ActivateHomepageTemplateAsync(idWebsite, templateId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { TemplateId = templateId }));
    }

    // ── DELETE /api/website-studio/broker/homepage-templates/{templateId} ───────────────

    [HttpDelete("broker/homepage-templates/{templateId:int}")]
    public async Task<IActionResult> DeleteHomepageTemplate(int templateId)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var existing = await repo.GetHomepageTemplateByIdAsync(idWebsite, templateId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Template not found."));

        await repo.DeleteHomepageTemplateAsync(idWebsite, templateId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { TemplateId = templateId }));
    }

    // ── GET /api/website-studio/broker/style ───────────────────────────────────────────────

    [HttpGet("broker/style")]
    public async Task<IActionResult> GetStyle()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var style = await repo.GetStyleManagementAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { StyleManagement = style }));
    }

    // ── PUT /api/website-studio/broker/style ───────────────────────────────────────────────

    [HttpPut("broker/style")]
    public async Task<IActionResult> SaveStyle([FromBody] StyleManagement style)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveStyleManagementAsync(idWebsite, style);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/fonts ─────────────────────────────────────────────

    [HttpGet("broker/fonts")]
    public async Task<IActionResult> GetFonts()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var fonts = await repo.GetFontsAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Fonts = fonts }));
    }

    // ── GET /api/website-studio/broker/seo ───────────────────────────────────────────────

    [HttpGet("broker/seo")]
    public async Task<IActionResult> GetSeo()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var seo = await repo.GetSeoAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Seo = seo }));
    }

    // ── PUT /api/website-studio/broker/seo ───────────────────────────────────────────────

    [HttpPut("broker/seo")]
    public async Task<IActionResult> SaveSeo([FromBody] SeoSettings seo)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveSeoAsync(idWebsite, seo);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/google ─────────────────────────────────────────────

    [HttpGet("broker/google")]
    public async Task<IActionResult> GetGoogle()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var google = await repo.GetGoogleAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Google = google }));
    }

    // ── PUT /api/website-studio/broker/google ─────────────────────────────────────────────

    [HttpPut("broker/google")]
    public async Task<IActionResult> SaveGoogle([FromBody] GoogleSettings google)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveGoogleAsync(idWebsite, google);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/domain ─────────────────────────────────────────────

    [HttpGet("broker/domain")]
    public async Task<IActionResult> GetDomain()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var domain = await repo.GetDomainAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Domain = domain }));
    }

    // ── PUT /api/website-studio/broker/domain ─────────────────────────────────────────────

    [HttpPut("broker/domain")]
    public async Task<IActionResult> SaveDomain([FromBody] DomainSettings domain)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveDomainAsync(idWebsite, domain);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/domain/status ─────────────────────────────────────

    [HttpGet("broker/domain/status")]
    public async Task<IActionResult> GetDomainStatus()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var domain = await repo.GetDomainAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new
        {
            HasCustomDomain  = !string.IsNullOrEmpty(domain?.DomainName),
            DomainName       = domain?.DomainName,
            IsOwnDomain      = domain?.IsOwnDomain ?? false,
            IsSslEnabled     = domain?.IsSslEnabled ?? false,
            IsSslAdded       = domain?.IsSslAdded ?? false
        }));
    }

    // ── GET /api/website-studio/broker/ssl/status ───────────────────────────────────────

    [HttpGet("broker/ssl/status")]
    public async Task<IActionResult> GetSslTicketStatus()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var domain = await repo.GetDomainAsync(idWebsite);
        if (string.IsNullOrEmpty(domain?.DomainName))
            return Ok(WebsiteStudioEnvelope<object>.Ok(new { SslTicket = (object?)null }));

        var ticket = await repo.GetSslTicketStatusAsync(domain.DomainName);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { SslTicket = ticket }));
    }

    // ── GET /api/website-studio/broker/ssl/is-added ──────────────────────────────────────

    [HttpGet("broker/ssl/is-added")]
    public async Task<IActionResult> GetSslIsAdded()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var domain = await repo.GetDomainAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { IsSslAdded = domain?.IsSslAdded ?? false }));
    }

    // ── PUT /api/website-studio/broker/ssl/certificate ───────────────────────────────────

    [HttpPut("broker/ssl/certificate")]
    public async Task<IActionResult> SetSslCertificate([FromBody] SetSslCertificateRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SetSslCertificateAsync(idWebsite, req.IsSslAdded, req.IsSslEnabled);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/colors/collections ───────────────────────────────

    [HttpGet("broker/colors/collections")]
    public async Task<IActionResult> GetColorCollections()
    {
        var collections = await repo.GetColorCollectionsAsync();
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Collections = collections }));
    }

    // ── GET /api/website-studio/broker/colors/header-styles ──────────────────────────────

    [HttpGet("broker/colors/header-styles")]
    public async Task<IActionResult> GetHeaderStyles()
    {
        var styles = await repo.GetHeaderStylesAsync();
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { HeaderStyles = styles }));
    }

    // ── GET /api/website-studio/broker/colors/presets ──────────────────────────────────

    [HttpGet("broker/colors/presets")]
    public async Task<IActionResult> GetPresetColors()
    {
        var presets = await repo.GetPresetColorsAsync();
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { PresetColors = presets }));
    }

    // ── GET /api/website-studio/broker/carousel/slides[?type=] ──────────────────────────

    [HttpGet("broker/carousel/slides")]
    public async Task<IActionResult> GetCarouselSlides([FromQuery] string? type)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var slides = await repo.GetCarouselSlidesAsync(idWebsite, type);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slides = slides }));
    }

    // ── POST /api/website-studio/broker/carousel/slides ────────────────────────────────

    [HttpPost("broker/carousel/slides")]
    public async Task<IActionResult> CreateCarouselSlide([FromBody] SaveSlideRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var newId = await repo.CreateCarouselSlideAsync(idWebsite, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { IdSlide = newId }));
    }

    // ── GET /api/website-studio/broker/carousel/slides/{slideId} ─────────────────────────

    [HttpGet("broker/carousel/slides/{slideId:int}")]
    public async Task<IActionResult> GetCarouselSlide(int slideId)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var slide = await repo.GetCarouselSlideByIdAsync(idWebsite, slideId);
        if (slide is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slide = slide }));
    }

    // ── PUT /api/website-studio/broker/carousel/slides/{slideId} ─────────────────────────

    [HttpPut("broker/carousel/slides/{slideId:int}")]
    public async Task<IActionResult> UpdateCarouselSlide(int slideId, [FromBody] SaveSlideRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var existing = await repo.GetCarouselSlideByIdAsync(idWebsite, slideId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        await repo.UpdateCarouselSlideAsync(idWebsite, slideId, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { IdSlide = slideId }));
    }

    // ── DELETE /api/website-studio/broker/carousel/slides/{slideId} ────────────────────────

    [HttpDelete("broker/carousel/slides/{slideId:int}")]
    public async Task<IActionResult> DeleteCarouselSlide(int slideId)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var existing = await repo.GetCarouselSlideByIdAsync(idWebsite, slideId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        await repo.DeleteCarouselSlideAsync(idWebsite, slideId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { IdSlide = slideId }));
    }

    // ── PUT /api/website-studio/broker/carousel/slides/activate ────────────────────────

    [HttpPut("broker/carousel/slides/activate")]
    public async Task<IActionResult> ActivateCarouselSlides([FromBody] SlideActivationRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.ActivateCarouselSlidesAsync(idWebsite, req.Type, active: true);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/broker/carousel/slides/deactivate ──────────────────────

    [HttpPut("broker/carousel/slides/deactivate")]
    public async Task<IActionResult> DeactivateCarouselSlides([FromBody] SlideActivationRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.ActivateCarouselSlidesAsync(idWebsite, req.Type, active: false);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/broker/carousel/slides/order ─────────────────────────

    [HttpPut("broker/carousel/slides/order")]
    public async Task<IActionResult> ReorderCarouselSlides([FromBody] IEnumerable<SlideOrderItem> orders)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.ReorderCarouselSlidesAsync(idWebsite, orders);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/carousel/display ────────────────────────────────

    [HttpGet("broker/carousel/display")]
    public async Task<IActionResult> GetCarouselDisplay()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var opt = await repo.GetCarouselDisplayOptionAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Display = opt }));
    }

    // ── PUT /api/website-studio/broker/carousel/display ────────────────────────────────

    [HttpPut("broker/carousel/display")]
    public async Task<IActionResult> SaveCarouselDisplay([FromBody] CarouselDisplayOption opt)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveCarouselDisplayOptionAsync(idWebsite, opt);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/carousel/auto-activate ───────────────────────────

    [HttpGet("broker/carousel/auto-activate")]
    public async Task<IActionResult> GetAutoActivate()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var settings = await repo.GetCarouselSettingsAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { AutoActivate = settings?.AutoActivate ?? false }));
    }

    // ── PUT /api/website-studio/broker/carousel/auto-activate/enable ────────────────────

    [HttpPut("broker/carousel/auto-activate/enable")]
    public async Task<IActionResult> EnableAutoActivate()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SetAutoActivateAsync(idWebsite, true);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/broker/carousel/auto-activate/disable ───────────────────

    [HttpPut("broker/carousel/auto-activate/disable")]
    public async Task<IActionResult> DisableAutoActivate()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SetAutoActivateAsync(idWebsite, false);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/carousel/new-listings ───────────────────────────

    [HttpGet("broker/carousel/new-listings")]
    public async Task<IActionResult> GetHasNewListings()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var settings = await repo.GetCarouselSettingsAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { HasNewListingsBeenAdded = settings?.HasNewListingsBeenAdded ?? false }));
    }

    // ── PUT /api/website-studio/broker/carousel/new-listings ───────────────────────────

    [HttpPut("broker/carousel/new-listings")]
    public async Task<IActionResult> SetHasNewListings([FromBody] SetHasNewListingsRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SetHasNewListingsBeenAddedAsync(idWebsite, req.HasNewListingsBeenAdded);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── POST /api/website-studio/broker/carousel/check-feed ───────────────────────────

    [HttpPost("broker/carousel/check-feed")]
    public async Task<IActionResult> CheckNewFeedListings()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var settings = await repo.GetCarouselSettingsAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new
        {
            FeedListingIds          = settings?.FeedListingIds,
            HasNewListingsBeenAdded = settings?.HasNewListingsBeenAdded ?? false
        }));
    }

    // ── GET /api/website-studio/broker/carousel/videos/locations ────────────────────────

    [HttpGet("broker/carousel/videos/locations")]
    public async Task<IActionResult> GetVideoLocations()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var idAccountGroup = await repo.GetIdAccountGroupAsync(idWebsite);
        if (idAccountGroup is null)
            return BadRequest(WebsiteStudioEnvelope<object>.Fail(
                "Could not resolve account group for website " + idWebsite + "."));

        var locations = await repo.GetVideoLocationsAsync(idAccountGroup.Value);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Locations = locations }));
    }

    // ── GET /api/website-studio/broker/carousel/videos/locations/{regionId}/slides

    [HttpGet("broker/carousel/videos/locations/{regionId:int}/slides")]
    public async Task<IActionResult> GetVideoSlidesByRegion(int regionId)
    {
        var (_, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var slides = await repo.GetVideoSlidesByRegionAsync(regionId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { VideoSlides = slides }));
    }
}
