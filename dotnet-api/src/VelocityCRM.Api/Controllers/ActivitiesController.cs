using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Api.Requests.Activities;
using VelocityCRM.Core.Activities;

namespace VelocityCRM.Api.Controllers;

[Route("api/activities")]
public class ActivitiesController(IActivityRepository repo) : ApiControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? contactId       = null,
        [FromQuery] string? type            = null,
        [FromQuery] string? status          = null,
        [FromQuery] string? from            = null,
        [FromQuery] string? to              = null,
        [FromQuery] string? externalId      = null,
        [FromQuery] string? direction       = null,
        [FromQuery] int     limit           = 100,
        [FromQuery] int     offset          = 0)
    {
        var filter = new ActivityListFilter(contactId, type, status, from, to, externalId, direction, limit, offset);
        var items  = await repo.ListAsync(OrgId, AgentId, filter);
        return Ok(items);
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(Activity), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Get(Guid id)
    {
        var activity = await repo.GetAsync(OrgId, AgentId, id);
        return activity is null ? NotFound() : Ok(activity);
    }

    [HttpPost]
    [ProducesResponseType(typeof(Activity), 201)]
    public async Task<IActionResult> Create([FromBody] CreateActivityRequest req)
    {
        var activity = new Activity
        {
            Id              = req.Id ?? Guid.Empty,
            OrgId           = OrgId,
            AgentId         = AgentId,
            ContactId       = req.ContactId,
            PersonId        = req.PersonId,
            Type            = req.Type,
            Subtype         = req.Subtype,
            Status          = req.Status,
            D               = DateOnly.Parse(req.D),
            Dt              = req.Dt is not null ? DateTime.Parse(req.Dt).ToUniversalTime() : null,
            DurationMinutes = req.DurationMinutes,
            Subject         = req.Subject,
            Message         = req.Message,
            Location        = req.Location,
            Source          = req.Source,
            Direction       = req.Direction,
            ExternalId      = req.ExternalId,
            ExternalEtag    = req.ExternalEtag,
        };
        var created = await repo.CreateAsync(activity);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    [HttpPatch("{id:guid}")]
    [ProducesResponseType(typeof(Activity), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateActivityRequest req)
    {
        var existing = await repo.GetAsync(OrgId, AgentId, id);
        if (existing is null) return NotFound();

        existing.ContactId       = req.ContactId       ?? existing.ContactId;
        existing.PersonId        = req.PersonId        ?? existing.PersonId;
        existing.Type            = req.Type            ?? existing.Type;
        existing.Subtype         = req.Subtype         ?? existing.Subtype;
        existing.Status          = req.Status          ?? existing.Status;
        existing.D               = req.D is not null ? DateOnly.Parse(req.D) : existing.D;
        existing.Dt              = req.Dt is not null ? DateTime.Parse(req.Dt).ToUniversalTime() : existing.Dt;
        existing.DurationMinutes = req.DurationMinutes ?? existing.DurationMinutes;
        existing.Subject         = req.Subject         ?? existing.Subject;
        existing.Message         = req.Message         ?? existing.Message;
        existing.Location        = req.Location        ?? existing.Location;
        existing.Source          = req.Source          ?? existing.Source;
        existing.Direction       = req.Direction       ?? existing.Direction;
        existing.ExternalId      = req.ExternalId      ?? existing.ExternalId;
        existing.ExternalEtag    = req.ExternalEtag    ?? existing.ExternalEtag;

        var updated = await repo.UpdateAsync(existing);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Delete(Guid id)
    {
        var deleted = await repo.DeleteAsync(OrgId, AgentId, id);
        return deleted ? NoContent() : NotFound();
    }
}
