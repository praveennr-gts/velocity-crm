using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.TestimonialsPress;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/press")]
[Authorize]
[Produces("application/json")]
public class PressController(ITestimonialsPressRepository repo) : ApiControllerBase
{
    private string UserType =>
        User.FindFirst("user_type")?.Value ?? "agent";

    private Guid? SubjectId =>
        Guid.TryParse(User.FindFirst("sub")?.Value, out var g) ? g : null;

    private Guid? OrgIdNullable =>
        Guid.TryParse(User.FindFirst("org_id")?.Value, out var g) ? g : null;

    // ── GET /api/website-studio/press ─────────────────────────────────────────

    [HttpGet]
    public async Task<IActionResult> GetPressItems()
    {
        if (UserType == "broker")
        {
            var items = await repo.GetBrokerPressAsync(OrgId);
            return Ok(new { status = true, data = new { Press = items } });
        }

        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        var agentItems = await repo.GetAgentPressAsync(uid.Value);
        return Ok(new { status = true, data = new { Press = agentItems } });
    }

    // ── POST /api/website-studio/press ────────────────────────────────────────

    [HttpPost]
    public async Task<IActionResult> CreatePressItem([FromBody] SavePressItemRequest req)
    {
        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        Guid newId;
        if (UserType == "broker")
            newId = await repo.CreateBrokerPressItemAsync(OrgId, uid.Value, req);
        else
            newId = await repo.CreateAgentPressItemAsync(uid.Value, OrgIdNullable, req);

        return Ok(new { status = true, data = new { Id = newId } });
    }

    // ── PUT /api/website-studio/press/{id} ───────────────────────────────────

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> UpdatePressItem(Guid id, [FromBody] SavePressItemRequest req)
    {
        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        if (UserType == "broker")
            await repo.UpdateBrokerPressItemAsync(OrgId, id, req);
        else
            await repo.UpdateAgentPressItemAsync(uid.Value, id, req);

        return Ok(new { status = true, data = new { Id = id } });
    }

    // ── DELETE /api/website-studio/press/{id} ────────────────────────────────

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeletePressItem(Guid id)
    {
        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        if (UserType == "broker")
            await repo.DeleteBrokerPressItemAsync(OrgId, id);
        else
            await repo.DeleteAgentPressItemAsync(uid.Value, id);

        return Ok(new { status = true, data = new { Id = id } });
    }
}
