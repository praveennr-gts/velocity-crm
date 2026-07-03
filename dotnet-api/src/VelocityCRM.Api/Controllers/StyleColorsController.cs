using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.StyleColors;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/style-colors")]
[Authorize]
[Produces("application/json")]
public class StyleColorsController(IStyleColorsRepository repo) : ApiControllerBase
{
    private string UserType =>
        User.FindFirst("user_type")?.Value ?? "agent";

    private Guid? SubjectId =>
        Guid.TryParse(User.FindFirst("sub")?.Value, out var g) ? g : null;

    private Guid? OrgIdNullable =>
        Guid.TryParse(User.FindFirst("org_id")?.Value, out var g) ? g : null;

    private (Guid? OrgId, Guid? AppUserId, string WebsiteType, IActionResult? Err) Resolve()
    {
        if (UserType == "broker")
            return (OrgId, null, "broker", null);

        var uid = SubjectId;
        if (uid is null)
            return (null, null, "agent",
                Unauthorized(new { status = false, message = "Missing user identity." }));

        // Agents include OrgId — style_settings check constraint requires it for agent rows.
        return (OrgIdNullable, uid, "agent", null);
    }

    private IActionResult BrokerOnly() =>
        StatusCode(403, new { status = false, message = "This endpoint is available for broker accounts only." });

    // ── GET /api/website-studio/style-colors ─────────────────────────────────────

    [HttpGet]
    public async Task<IActionResult> GetStyleSettings()
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var settings = await repo.GetStyleSettingsAsync(orgId, appUserId, wt);
        return Ok(new { status = true, data = new { StyleManagement = settings } });
    }

    // ── PUT /api/website-studio/style-colors ─────────────────────────────────────

    [HttpPut]
    public async Task<IActionResult> SaveStyleSettings([FromBody] SaveStyleSettingsRequest req)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        await repo.SaveStyleSettingsAsync(orgId, appUserId, wt, req);
        return Ok(new { status = true });
    }

    // ── GET /api/website-studio/style-colors/fonts ───────────────────────────────

    [HttpGet("fonts")]
    public async Task<IActionResult> GetFonts()
    {
        var (orgId, _, wt, err) = Resolve();
        if (err is not null) return err;

        var fonts = await repo.GetFontsAsync(wt, orgId);
        return Ok(new { status = true, data = new { Fonts = fonts } });
    }

    // ── GET /api/website-studio/style-colors/collections ────────────────────────

    [HttpGet("collections")]
    public async Task<IActionResult> GetColorCollections()
    {
        var (_, _, wt, err) = Resolve();
        if (err is not null) return err;

        var collections = await repo.GetColorCollectionsAsync(wt);
        return Ok(new { status = true, data = new { Collections = collections } });
    }

    // ── GET /api/website-studio/style-colors/header-styles ───────────────────────

    [HttpGet("header-styles")]
    public async Task<IActionResult> GetHeaderStyles()
    {
        var (_, _, wt, err) = Resolve();
        if (err is not null) return err;

        var styles = await repo.GetHeaderStylesAsync(wt);
        return Ok(new { status = true, data = new { HeaderStyles = styles } });
    }

    // ── GET /api/website-studio/style-colors/presets ─────────────────────────────

    [HttpGet("presets")]
    public async Task<IActionResult> GetPresetColors()
    {
        var (_, _, wt, err) = Resolve();
        if (err is not null) return err;

        var presets = await repo.GetPresetColorsAsync(wt);
        return Ok(new { status = true, data = new { PresetColors = presets } });
    }

    // ── GET /api/website-studio/style-colors/style-section ───────────────────────

    [HttpGet("style-section")]
    public async Task<IActionResult> GetStyleSection()
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var section = await repo.GetStyleSectionAsync(orgId, appUserId, wt);
        return Ok(new { status = true, data = new { StyleSection = section } });
    }

    // ── PUT /api/website-studio/style-colors/style-section ───────────────────────

    [HttpPut("style-section")]
    public async Task<IActionResult> SaveStyleSection([FromBody] SaveStyleSectionRequest req)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        await repo.SaveStyleSectionAsync(orgId, appUserId, wt, req.StyleSectionJson);
        return Ok(new { status = true });
    }

    // ── GET /api/website-studio/style-colors/footer ──────────────────────────────

    [HttpGet("footer")]
    public async Task<IActionResult> GetFooterText()
    {
        if (UserType != "broker") return BrokerOnly();
        var footer = await repo.GetFooterTextAsync(OrgId);
        return Ok(new { status = true, data = new { Footer = footer } });
    }

    // ── PUT /api/website-studio/style-colors/footer ──────────────────────────────

    [HttpPut("footer")]
    public async Task<IActionResult> SaveFooterText([FromBody] SaveFooterTextRequest req)
    {
        if (UserType != "broker") return BrokerOnly();
        await repo.SaveFooterTextAsync(OrgId, req.FooterText);
        return Ok(new { status = true });
    }
}
