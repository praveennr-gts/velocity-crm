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

        var response = await repo.GetSeoAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new
        {
            defaultSEO = response.DefaultSeo,
            customSEO  = response.CustomSeo
        }));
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
    // Returns combined { Slides, DisplayOption } — FE expects this shape from getBrokerSlides

    [HttpGet("broker/carousel/slides")]
    public async Task<IActionResult> GetCarouselSlides([FromQuery] string? type)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var slides        = await repo.GetCarouselSlidesAsync(orgId, type);
        var displayOption = await repo.GetCarouselDisplayOptionAsync(orgId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slides = slides, DisplayOption = displayOption }));
    }

    // ── POST /api/website-studio/broker/carousel/slides ────────────────────────────────

    [HttpPost("broker/carousel/slides")]
    public async Task<IActionResult> CreateCarouselSlide([FromBody] SaveSlideRequest req)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var newId = await repo.CreateCarouselSlideAsync(orgId, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = newId }));
    }

    // ── GET /api/website-studio/broker/carousel/slides/{slideId:guid} ────────────────────

    [HttpGet("broker/carousel/slides/{slideId:guid}")]
    public async Task<IActionResult> GetCarouselSlide(Guid slideId)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var slide = await repo.GetCarouselSlideByIdAsync(orgId, slideId);
        if (slide is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Slide = slide }));
    }

    // ── PUT /api/website-studio/broker/carousel/slides/{slideId:guid} ────────────────────

    [HttpPut("broker/carousel/slides/{slideId:guid}")]
    public async Task<IActionResult> UpdateCarouselSlide(Guid slideId, [FromBody] SaveSlideRequest req)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var existing = await repo.GetCarouselSlideByIdAsync(orgId, slideId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        await repo.UpdateCarouselSlideAsync(orgId, slideId, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = slideId }));
    }

    // ── DELETE /api/website-studio/broker/carousel/slides/{slideId:guid} ──────────────────

    [HttpDelete("broker/carousel/slides/{slideId:guid}")]
    public async Task<IActionResult> DeleteCarouselSlide(Guid slideId)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var existing = await repo.GetCarouselSlideByIdAsync(orgId, slideId);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Slide not found."));

        await repo.DeleteCarouselSlideAsync(orgId, slideId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = slideId }));
    }

    // ── PUT /api/website-studio/broker/carousel/slides/activate ────────────────────────

    [HttpPut("broker/carousel/slides/activate")]
    public async Task<IActionResult> ActivateCarouselSlides([FromBody] SlideActivationRequest req)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        await repo.ActivateCarouselSlidesAsync(orgId, req.Type, active: true);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/broker/carousel/slides/deactivate ──────────────────────

    [HttpPut("broker/carousel/slides/deactivate")]
    public async Task<IActionResult> DeactivateCarouselSlides([FromBody] SlideActivationRequest req)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        await repo.ActivateCarouselSlidesAsync(orgId, req.Type, active: false);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/broker/carousel/slides/order ─────────────────────────

    [HttpPut("broker/carousel/slides/order")]
    public async Task<IActionResult> ReorderCarouselSlides([FromBody] SlideOrderItem order)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        await repo.ReorderCarouselSlidesAsync(orgId, order);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/carousel/display ────────────────────────────────

    [HttpGet("broker/carousel/display")]
    public async Task<IActionResult> GetCarouselDisplay()
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var opt = await repo.GetCarouselDisplayOptionAsync(orgId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Display = opt }));
    }

    // ── PUT /api/website-studio/broker/carousel/display ────────────────────────────────

    [HttpPut("broker/carousel/display")]
    public async Task<IActionResult> SaveCarouselDisplay([FromBody] CarouselDisplayOption opt)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        await repo.SaveCarouselDisplayOptionAsync(orgId, opt);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/carousel/auto-activate ───────────────────────────
    // AutoActivate lives in carousel_display_options, not carousel_settings

    [HttpGet("broker/carousel/auto-activate")]
    public async Task<IActionResult> GetAutoActivate()
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var opt = await repo.GetCarouselDisplayOptionAsync(orgId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { AutoActivate = opt?.AutoActivate ?? false }));
    }

    // ── PUT /api/website-studio/broker/carousel/auto-activate/enable ────────────────────

    [HttpPut("broker/carousel/auto-activate/enable")]
    public async Task<IActionResult> EnableAutoActivate()
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        await repo.SetAutoActivateAsync(orgId, true);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/broker/carousel/auto-activate/disable ───────────────────

    [HttpPut("broker/carousel/auto-activate/disable")]
    public async Task<IActionResult> DisableAutoActivate()
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        await repo.SetAutoActivateAsync(orgId, false);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/carousel/new-listings ───────────────────────────

    [HttpGet("broker/carousel/new-listings")]
    public async Task<IActionResult> GetHasNewListings()
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var settings = await repo.GetCarouselSettingsAsync(orgId);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { HasNewListingsBeenAdded = settings?.HasNewListingsBeenAdded ?? false }));
    }

    // ── PUT /api/website-studio/broker/carousel/new-listings ───────────────────────────

    [HttpPut("broker/carousel/new-listings")]
    public async Task<IActionResult> SetHasNewListings([FromBody] SetHasNewListingsRequest req)
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        await repo.SetHasNewListingsBeenAddedAsync(orgId, req.HasNewListingsBeenAdded);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── POST /api/website-studio/broker/carousel/check-feed ───────────────────────────

    [HttpPost("broker/carousel/check-feed")]
    public async Task<IActionResult> CheckNewFeedListings()
    {
        if (OrgId is not { } orgId)
            return Unauthorized(WebsiteStudioEnvelope<object>.Fail("Missing org_id claim."));

        var settings = await repo.GetCarouselSettingsAsync(orgId);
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

    // ── IdAppuser resolver ────────────────────────────────────────────────────────

    private async Task<(int IdAppuser, IActionResult? Error)> ResolveIdAppuserAsync()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return (0, err);

        var idAppuser = await repo.GetIdAppuserAsync(idWebsite);
        if (idAppuser is null or 0)
            return (0, BadRequest(WebsiteStudioEnvelope<object>.Fail(
                "Could not resolve agent user for website " + idWebsite + ". " +
                "Ensure BrokerWebsite_AdminUsers has an entry for this website.")));

        return (idAppuser.Value, null);
    }

    // ── GET /api/website-studio/broker/navigation ─────────────────────────────────

    [HttpGet("broker/navigation")]
    public async Task<IActionResult> GetNavigation()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var nav = await repo.GetNavigationAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Navigation = nav }));
    }

    // ── PUT /api/website-studio/broker/navigation ─────────────────────────────────

    [HttpPut("broker/navigation")]
    public async Task<IActionResult> SaveNavigation([FromBody] SaveNavigationRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveNavigationAsync(idWebsite, req.CurrentPages);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── PUT /api/website-studio/broker/navigation/service-areas/validate ──────────

    [HttpPut("broker/navigation/service-areas/validate")]
    public async Task<IActionResult> SetServiceAreasValid([FromBody] SetServiceAreasValidRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SetServiceAreasValidAsync(idWebsite, req.AreServiceAreaNodesValid);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/pages ──────────────────────────────────────

    [HttpGet("broker/pages")]
    public async Task<IActionResult> GetCustomPages()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var pages = await repo.GetCustomPagesAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Pages = pages }));
    }

    // ── GET /api/website-studio/broker/pages/{id} ─────────────────────────────────

    [HttpGet("broker/pages/{id:int}")]
    public async Task<IActionResult> GetCustomPage(int id)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var page = await repo.GetCustomPageByIdAsync(idWebsite, id);
        if (page is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Custom page not found."));

        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Page = page }));
    }

    // ── POST /api/website-studio/broker/pages ─────────────────────────────────────

    [HttpPost("broker/pages")]
    public async Task<IActionResult> CreateCustomPage([FromBody] SaveCustomPageRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var newId = await repo.CreateCustomPageAsync(idWebsite, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = newId }));
    }

    // ── PUT /api/website-studio/broker/pages/{id} ─────────────────────────────────

    [HttpPut("broker/pages/{id:int}")]
    public async Task<IActionResult> UpdateCustomPage(int id, [FromBody] SaveCustomPageRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var existing = await repo.GetCustomPageByIdAsync(idWebsite, id);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Custom page not found."));

        await repo.UpdateCustomPageAsync(idWebsite, id, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = id }));
    }

    // ── DELETE /api/website-studio/broker/pages/{id} ──────────────────────────────

    [HttpDelete("broker/pages/{id:int}")]
    public async Task<IActionResult> DeleteCustomPage(int id)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var existing = await repo.GetCustomPageByIdAsync(idWebsite, id);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Custom page not found."));

        await repo.DeleteCustomPageAsync(idWebsite, id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = id }));
    }

    // ── GET /api/website-studio/broker/pages/{id}/meta ───────────────────────────

    [HttpGet("broker/pages/{id:int}/meta")]
    public async Task<IActionResult> GetCustomPageMeta(int id)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var page = await repo.GetCustomPageByIdAsync(idWebsite, id);
        if (page is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Custom page not found."));

        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Meta = page.Meta }));
    }

    // ── PUT /api/website-studio/broker/pages/{id}/meta ───────────────────────────

    [HttpPut("broker/pages/{id:int}/meta")]
    public async Task<IActionResult> SaveCustomPageMeta(int id, [FromBody] SaveCustomPageMetaRequest req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var existing = await repo.GetCustomPageByIdAsync(idWebsite, id);
        if (existing is null)
            return NotFound(WebsiteStudioEnvelope<object>.Fail("Custom page not found."));

        await repo.SaveCustomPageMetaAsync(idWebsite, id, req.Meta);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = id }));
    }

    // ── GET /api/website-studio/broker/testimonials ───────────────────────────────

    [HttpGet("broker/testimonials")]
    public async Task<IActionResult> GetTestimonials()
    {
        var (idAppuser, err) = await ResolveIdAppuserAsync();
        if (err is not null) return err;

        var items = await repo.GetTestimonialsAsync(idAppuser);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Testimonials = items }));
    }

    // ── POST /api/website-studio/broker/testimonials ──────────────────────────────

    [HttpPost("broker/testimonials")]
    public async Task<IActionResult> CreateTestimonial([FromBody] SaveTestimonialRequest req)
    {
        var (idAppuser, err) = await ResolveIdAppuserAsync();
        if (err is not null) return err;

        var newId = await repo.CreateTestimonialAsync(idAppuser, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = newId }));
    }

    // ── PUT /api/website-studio/broker/testimonials/{id} ─────────────────────────

    [HttpPut("broker/testimonials/{id:int}")]
    public async Task<IActionResult> UpdateTestimonial(int id, [FromBody] SaveTestimonialRequest req)
    {
        var (idAppuser, err) = await ResolveIdAppuserAsync();
        if (err is not null) return err;

        await repo.UpdateTestimonialAsync(idAppuser, id, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = id }));
    }

    // ── DELETE /api/website-studio/broker/testimonials/{id} ──────────────────────

    [HttpDelete("broker/testimonials/{id:int}")]
    public async Task<IActionResult> DeleteTestimonial(int id)
    {
        var (idAppuser, err) = await ResolveIdAppuserAsync();
        if (err is not null) return err;

        await repo.DeleteTestimonialAsync(idAppuser, id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = id }));
    }

    // ── GET /api/website-studio/broker/press ─────────────────────────────────────

    [HttpGet("broker/press")]
    public async Task<IActionResult> GetPressItems()
    {
        var (idAppuser, err) = await ResolveIdAppuserAsync();
        if (err is not null) return err;

        var items = await repo.GetPressItemsAsync(idAppuser);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Press = items }));
    }

    // ── POST /api/website-studio/broker/press ────────────────────────────────────

    [HttpPost("broker/press")]
    public async Task<IActionResult> CreatePressItem([FromBody] SavePressItemRequest req)
    {
        var (idAppuser, err) = await ResolveIdAppuserAsync();
        if (err is not null) return err;

        var newId = await repo.CreatePressItemAsync(idAppuser, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = newId }));
    }

    // ── PUT /api/website-studio/broker/press/{id} ────────────────────────────────

    [HttpPut("broker/press/{id:int}")]
    public async Task<IActionResult> UpdatePressItem(int id, [FromBody] SavePressItemRequest req)
    {
        var (idAppuser, err) = await ResolveIdAppuserAsync();
        if (err is not null) return err;

        await repo.UpdatePressItemAsync(idAppuser, id, req);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = id }));
    }

    // ── DELETE /api/website-studio/broker/press/{id} ─────────────────────────────

    [HttpDelete("broker/press/{id:int}")]
    public async Task<IActionResult> DeletePressItem(int id)
    {
        var (idAppuser, err) = await ResolveIdAppuserAsync();
        if (err is not null) return err;

        await repo.DeletePressItemAsync(idAppuser, id);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Id = id }));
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

    // ── GET /api/website-studio/broker/style-section ─────────────────────────────

    [HttpGet("broker/style-section")]
    public async Task<IActionResult> GetStyleSection()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var section = await repo.GetStyleSectionAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { StyleSection = section }));
    }

    // ── PUT /api/website-studio/broker/style-section ─────────────────────────────

    [HttpPut("broker/style-section")]
    public async Task<IActionResult> SaveStyleSection([FromBody] BrokerStyleSection req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveStyleSectionAsync(idWebsite, req.StyleSectionJson);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { }));
    }

    // ── GET /api/website-studio/broker/footer ────────────────────────────────────

    [HttpGet("broker/footer")]
    public async Task<IActionResult> GetFooterText()
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        var footer = await repo.GetFooterTextAsync(idWebsite);
        return Ok(WebsiteStudioEnvelope<object>.Ok(new { Footer = footer }));
    }

    // ── PUT /api/website-studio/broker/footer ────────────────────────────────────

    [HttpPut("broker/footer")]
    public async Task<IActionResult> SaveFooterText([FromBody] BrokerFooterText req)
    {
        var (idWebsite, err) = await ResolveIdWebsiteAsync();
        if (err is not null) return err;

        await repo.SaveFooterTextAsync(idWebsite, req.FooterText);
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
