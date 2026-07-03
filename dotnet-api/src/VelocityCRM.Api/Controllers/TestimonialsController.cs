using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.TestimonialsPress;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/website-studio/testimonials")]
[Authorize]
[Produces("application/json")]
public class TestimonialsController(ITestimonialsPressRepository repo) : ApiControllerBase
{
    private string UserType =>
        User.FindFirst("user_type")?.Value ?? "agent";

    private Guid? SubjectId =>
        Guid.TryParse(User.FindFirst("sub")?.Value, out var g) ? g : null;

    private Guid? OrgIdNullable =>
        Guid.TryParse(User.FindFirst("org_id")?.Value, out var g) ? g : null;

    // ── GET /api/website-studio/testimonials ──────────────────────────────────

    [HttpGet]
    public async Task<IActionResult> GetTestimonials()
    {
        if (UserType == "broker")
        {
            var items = await repo.GetBrokerTestimonialsAsync(OrgId);
            return Ok(new { status = true, data = new { Testimonials = items } });
        }

        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        var agentItems = await repo.GetAgentTestimonialsAsync(uid.Value);
        return Ok(new { status = true, data = new { Testimonials = agentItems } });
    }

    // ── POST /api/website-studio/testimonials ─────────────────────────────────

    [HttpPost]
    public async Task<IActionResult> CreateTestimonial([FromBody] SaveTestimonialRequest req)
    {
        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        Guid newId;
        if (UserType == "broker")
            newId = await repo.CreateBrokerTestimonialAsync(OrgId, uid.Value, req);
        else
            newId = await repo.CreateAgentTestimonialAsync(uid.Value, OrgIdNullable, req);

        return Ok(new { status = true, data = new { Id = newId } });
    }

    // ── PUT /api/website-studio/testimonials/{id} ─────────────────────────────

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> UpdateTestimonial(Guid id, [FromBody] SaveTestimonialRequest req)
    {
        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        if (UserType == "broker")
            await repo.UpdateBrokerTestimonialAsync(OrgId, id, req);
        else
            await repo.UpdateAgentTestimonialAsync(uid.Value, id, req);

        return Ok(new { status = true, data = new { Id = id } });
    }

    // ── DELETE /api/website-studio/testimonials/{id} ──────────────────────────

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteTestimonial(Guid id)
    {
        var uid = SubjectId;
        if (uid is null)
            return Unauthorized(new { status = false, message = "Missing user identity." });

        if (UserType == "broker")
            await repo.DeleteBrokerTestimonialAsync(OrgId, id);
        else
            await repo.DeleteAgentTestimonialAsync(uid.Value, id);

        return Ok(new { status = true, data = new { Id = id } });
    }
}
