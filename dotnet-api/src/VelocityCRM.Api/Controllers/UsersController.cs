using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Users;

namespace VelocityCRM.Api.Controllers;

[Route("api/users")]
public class UsersController(IUserRepository users) : ApiControllerBase
{
    private static readonly HashSet<string> ValidRoles    = ["owner", "admin", "manager", "agent"];
    private static readonly HashSet<string> ValidStatuses = ["active", "inactive"];

    // GET /api/users?role=agent&status=active&userType=broker&page=1&pageSize=25
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? role,
        [FromQuery] string? status,
        [FromQuery] string? userType,
        [FromQuery] int page     = 1,
        [FromQuery] int pageSize = 25)
    {
        if (page < 1) page = 1;
        if (pageSize is < 1 or > 100) pageSize = 25;

        var result = await users.ListAsync(OrgId, role, status, userType, page, pageSize);
        return Ok(result);
    }

    // GET /api/users/{id}
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id)
    {
        var user = await users.GetAsync(OrgId, id);
        return user is null ? NotFound() : Ok(user);
    }

    // PATCH /api/users/{id}  — self OR admin+
    [HttpPatch("{id:guid}")]
    public async Task<IActionResult> PatchProfile(Guid id, [FromBody] PatchUserProfileRequest req)
    {
        var isSelf  = id == AgentId;
        var isAdmin = Role is "owner" or "admin";

        if (!isSelf && !isAdmin)
            return Forbid();

        var updated = await users.UpdateProfileAsync(OrgId, id, req.FirstName, req.LastName, req.Phone, req.AgentTitle);
        return updated ? NoContent() : NotFound();
    }

    // PATCH /api/users/{id}/status  — admin+ only
    [HttpPatch("{id:guid}/status")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> PatchStatus(Guid id, [FromBody] PatchUserStatusRequest req)
    {
        if (!ValidStatuses.Contains(req.Status))
            return BadRequest(new { error = $"status must be one of: {string.Join(", ", ValidStatuses)}" });

        if (id == AgentId && req.Status == "inactive")
            return BadRequest(new { error = "You cannot deactivate your own account." });

        var updated = await users.UpdateStatusAsync(OrgId, id, req.Status);
        return updated ? NoContent() : NotFound();
    }

    // PATCH /api/users/{id}/role  — admin+ only
    // After this succeeds, the caller must request /api/auth/reissue to get a fresh token.
    [HttpPatch("{id:guid}/role")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> PatchRole(Guid id, [FromBody] PatchUserRoleRequest req)
    {
        if (!ValidRoles.Contains(req.Role))
            return BadRequest(new { error = $"role must be one of: {string.Join(", ", ValidRoles)}" });

        var updated = await users.UpdateRoleAsync(OrgId, id, req.Role);
        if (!updated) return NotFound();

        return Ok(new { message = "Role updated. The affected user must call /api/auth/reissue to receive a new token." });
    }
}
