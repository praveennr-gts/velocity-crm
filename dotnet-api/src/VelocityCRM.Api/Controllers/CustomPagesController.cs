using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.CustomPages;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/custom-pages")]
[Authorize]
[Produces("application/json")]
public class CustomPagesController(ICustomPagesRepository repo) : ApiControllerBase
{
    // ── GET /api/website-studio/custom-pages ──────────────────────────────────────

    [HttpGet]
    public async Task<IActionResult> GetCustomPages()
    {
        var pages = await repo.GetCustomPagesAsync(OrgId);
        return Ok(new { status = true, data = new { Pages = pages } });
    }

    // ── GET /api/website-studio/custom-pages/{id} ─────────────────────────────────

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetCustomPage(Guid id)
    {
        var page = await repo.GetCustomPageByIdAsync(OrgId, id);
        if (page is null)
            return NotFound(new { status = false, message = "Custom page not found." });

        return Ok(new { status = true, data = new { Page = page } });
    }

    // ── POST /api/website-studio/custom-pages ─────────────────────────────────────

    [HttpPost]
    public async Task<IActionResult> CreateCustomPage([FromBody] SaveCustomPageRequest req)
    {
        var newId = await repo.CreateCustomPageAsync(OrgId, req);
        return Ok(new { status = true, data = new { Id = newId } });
    }

    // ── PUT /api/website-studio/custom-pages/{id} ─────────────────────────────────

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> UpdateCustomPage(Guid id, [FromBody] SaveCustomPageRequest req)
    {
        var existing = await repo.GetCustomPageByIdAsync(OrgId, id);
        if (existing is null)
            return NotFound(new { status = false, message = "Custom page not found." });

        await repo.UpdateCustomPageAsync(OrgId, id, req);
        return Ok(new { status = true, data = new { Id = id } });
    }

    // ── DELETE /api/website-studio/custom-pages/{id} ──────────────────────────────

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteCustomPage(Guid id)
    {
        var existing = await repo.GetCustomPageByIdAsync(OrgId, id);
        if (existing is null)
            return NotFound(new { status = false, message = "Custom page not found." });

        await repo.DeleteCustomPageAsync(OrgId, id);
        return Ok(new { status = true, data = new { Id = id } });
    }

    // ── GET /api/website-studio/custom-pages/{id}/meta ────────────────────────────

    [HttpGet("{id:guid}/meta")]
    public async Task<IActionResult> GetCustomPageMeta(Guid id)
    {
        var page = await repo.GetCustomPageByIdAsync(OrgId, id);
        if (page is null)
            return NotFound(new { status = false, message = "Custom page not found." });

        return Ok(new { status = true, data = new { Meta = page.Meta } });
    }

    // ── PUT /api/website-studio/custom-pages/{id}/meta ────────────────────────────

    [HttpPut("{id:guid}/meta")]
    public async Task<IActionResult> SaveCustomPageMeta(Guid id, [FromBody] SaveCustomPageMetaRequest req)
    {
        var existing = await repo.GetCustomPageByIdAsync(OrgId, id);
        if (existing is null)
            return NotFound(new { status = false, message = "Custom page not found." });

        await repo.SaveCustomPageMetaAsync(OrgId, id, req.Meta);
        return Ok(new { status = true, data = new { Id = id } });
    }
}
