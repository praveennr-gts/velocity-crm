using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Api.Requests.Teams;
using VelocityCRM.Core.Teams;

namespace VelocityCRM.Api.Controllers;

[Route("api/teams")]
public class TeamsController(ITeamRepository teams) : ApiControllerBase
{
    /// <summary>List all teams in the current org.</summary>
    [HttpGet]
    public async Task<IActionResult> List()
    {
        var result = await teams.ListAsync(OrgId);
        return Ok(result);
    }

    /// <summary>Create a new team. Requires owner or admin role.</summary>
    [HttpPost]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> Create([FromBody] CreateTeamRequest req)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        try
        {
            var team = await teams.CreateAsync(OrgId, req.Name);
            return CreatedAtAction(nameof(Get), new { id = team.Id }, team);
        }
        catch (Exception ex) when (ex.Message.Contains("uq_teams_org_name"))
        {
            return Conflict(new { error = $"A team named '{req.Name}' already exists in your organisation." });
        }
    }

    /// <summary>Get a team with its members.</summary>
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id)
    {
        var team = await teams.GetAsync(id, OrgId);
        if (team is null) return NotFound();

        var members = await teams.GetMembersAsync(id, OrgId);
        return Ok(new { team, members });
    }

    /// <summary>Rename a team. Requires owner or admin role.</summary>
    [HttpPatch("{id:guid}")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> Rename(Guid id, [FromBody] RenameTeamRequest req)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        var team = await teams.RenameAsync(id, OrgId, req.Name);
        return team is null ? NotFound() : Ok(team);
    }

    /// <summary>Delete a team. Requires owner or admin role.</summary>
    [HttpDelete("{id:guid}")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var deleted = await teams.DeleteAsync(id, OrgId);
        return deleted ? NoContent() : NotFound();
    }

    /// <summary>List members of a team.</summary>
    [HttpGet("{id:guid}/members")]
    public async Task<IActionResult> Members(Guid id)
    {
        var team = await teams.GetAsync(id, OrgId);
        if (team is null) return NotFound();

        var members = await teams.GetMembersAsync(id, OrgId);
        return Ok(members);
    }

    /// <summary>Add a user to a team. Requires owner or admin role.</summary>
    [HttpPost("{id:guid}/members")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> AddMember(Guid id, [FromBody] AddMemberRequest req)
    {
        if (!ModelState.IsValid) return BadRequest(ModelState);

        try
        {
            var member = await teams.AddMemberAsync(id, OrgId, req.UserId, req.IsLead);
            return Ok(member);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    /// <summary>Remove a user from a team. Requires owner or admin role.</summary>
    [HttpDelete("{id:guid}/members/{userId:guid}")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> RemoveMember(Guid id, Guid userId)
    {
        var removed = await teams.RemoveMemberAsync(id, OrgId, userId);
        return removed ? NoContent() : NotFound();
    }

    /// <summary>Set or remove a user's team-lead status. Requires owner or admin role.</summary>
    [HttpPatch("{id:guid}/members/{userId:guid}/lead")]
    [Authorize(Policy = "RequireAdmin")]
    public async Task<IActionResult> SetLead(Guid id, Guid userId, [FromBody] SetLeadRequest req)
    {
        var updated = await teams.SetLeadAsync(id, OrgId, userId, req.IsLead);
        return updated
            ? Ok(new { teamId = id, userId, isLead = req.IsLead })
            : NotFound();
    }

    /// <summary>Get teams the current user belongs to.</summary>
    [HttpGet("mine")]
    public async Task<IActionResult> Mine()
    {
        var result = await teams.GetUserTeamsAsync(AgentId, OrgId);
        return Ok(result);
    }
}
