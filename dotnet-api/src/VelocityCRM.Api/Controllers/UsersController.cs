using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Users;

namespace VelocityCRM.Api.Controllers;

[Route("api/users")]
public class UsersController(IUserRepository users, IUserContextRepository contexts) : ApiControllerBase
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

    // ── Context management ───────────────────────────────────────────────────

    // GET /api/users/{id}/contexts
    [HttpGet("{id:guid}/contexts")]
    public async Task<IActionResult> ListContexts(Guid id)
    {
        var result = await contexts.ListAsync(OrgId, id);
        return Ok(result);
    }

    // POST /api/users/{id}/contexts  — admin+ only
    [HttpPost("{id:guid}/contexts")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> AddContext(Guid id, [FromBody] AddContextRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name))
            return BadRequest(new { error = "name is required." });

        if (req.UserType is not "broker" and not "agent")
            return BadRequest(new { error = "userType must be 'broker' or 'agent'." });

        var newId = await contexts.AddAsync(OrgId, id, req);
        return newId is null ? NotFound() : CreatedAtAction(nameof(ListContexts), new { id }, new { id = newId });
    }

    // DELETE /api/users/{id}/contexts/{contextId}  — admin+ only
    [HttpDelete("{id:guid}/contexts/{contextId:guid}")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> RemoveContext(Guid id, Guid contextId)
    {
        var (found, error) = await contexts.RemoveAsync(OrgId, id, contextId);
        if (!found) return NotFound();
        if (error is not null) return BadRequest(new { error });
        return NoContent();
    }

    // PUT /api/users/{id}/contexts/{contextId}/activate  — self only
    // Client must call /api/auth/reissue after to get a fresh JWT with updated context claims.
    [HttpPut("{id:guid}/contexts/{contextId:guid}/activate")]
    public async Task<IActionResult> ActivateContext(Guid id, Guid contextId)
    {
        if (id != AgentId)
            return Forbid();

        var activated = await contexts.ActivateAsync(OrgId, id, contextId);
        if (!activated) return NotFound();

        return Ok(new { message = "Context activated. Call /api/auth/reissue to receive a fresh token." });
    }
}
