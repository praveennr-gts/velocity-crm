using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.HomepageTemplates;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/homepage-templates")]
[Authorize]
[Produces("application/json")]
public class HomepageTemplatesController(IHomepageTemplateRepository repo) : ApiControllerBase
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

    // ── GET /api/website-studio/homepage-templates ────────────────────────────

    [HttpGet]
    public async Task<IActionResult> List()
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var list = await repo.ListAsync(orgId, appUserId, wt);
        return Ok(new { status = true, data = new { HomePageTemplates = list } });
    }

    // ── GET /api/website-studio/homepage-templates/active ────────────────────

    [HttpGet("active")]
    public async Task<IActionResult> GetActive()
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var template = await repo.GetActiveAsync(orgId, appUserId, wt);
        return Ok(new { status = true, data = template });
    }

    // ── GET /api/website-studio/homepage-templates/{id} ──────────────────────

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var template = await repo.GetByIdAsync(id, orgId, appUserId, wt);
        if (template is null) return NotFound(new { status = false, message = "Template not found." });

        return Ok(new { status = true, data = template });
    }

    // ── POST /api/website-studio/homepage-templates ───────────────────────────

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveHomepageTemplateRequest req)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var id = await repo.CreateAsync(orgId, appUserId, wt, req);
        return Ok(new { status = true, data = new { Id = id } });
    }

    // ── PUT /api/website-studio/homepage-templates/{id} ──────────────────────

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] SaveHomepageTemplateRequest req)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var found = await repo.UpdateAsync(id, orgId, appUserId, wt, req);
        if (!found) return NotFound(new { status = false, message = "Template not found." });

        return Ok(new { status = true });
    }

    // ── POST /api/website-studio/homepage-templates/{id}/activate ────────────

    [HttpPost("{id:guid}/activate")]
    public async Task<IActionResult> Activate(Guid id)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var found = await repo.ActivateAsync(id, orgId, appUserId, wt);
        if (!found) return NotFound(new { status = false, message = "Template not found." });

        return Ok(new { status = true });
    }

    // ── DELETE /api/website-studio/homepage-templates/{id} ───────────────────

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var (orgId, appUserId, wt, err) = Resolve();
        if (err is not null) return err;

        var found = await repo.DeleteAsync(id, orgId, appUserId, wt);
        if (!found) return NotFound(new { status = false, message = "Template not found." });

        return Ok(new { status = true });
    }
}
