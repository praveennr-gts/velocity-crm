using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Api.Requests.Deals;
using VelocityCRM.Core.Deals;

namespace VelocityCRM.Api.Controllers;

[Route("api/deals")]
public class DealsController(IDealRepository repo) : ApiControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid?   contactId = null,
        [FromQuery] string? stage     = null,
        [FromQuery] int     limit     = 100,
        [FromQuery] int     offset    = 0)
    {
        var items = await repo.ListAsync(OrgId, AgentId, contactId, stage, limit, offset);
        return Ok(items);
    }

    [HttpPost]
    [ProducesResponseType(typeof(Deal), 201)]
    public async Task<IActionResult> Create([FromBody] CreateDealRequest req)
    {
        var deal = new Deal
        {
            OrgId     = OrgId,
            AgentId   = AgentId,
            ContactId = req.ContactId,
            Title     = req.Title,
            Value     = req.Value,
            Stage     = req.Stage,
            CloseDate = req.CloseDate is not null ? DateOnly.Parse(req.CloseDate) : null,
            Notes     = req.Notes,
        };
        var created = await repo.CreateAsync(deal);
        return StatusCode(201, created);
    }

    [HttpPatch("{id:guid}")]
    [ProducesResponseType(typeof(Deal), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateDealRequest req)
    {
        var existing = await repo.GetAsync(OrgId, AgentId, id);
        if (existing is null) return NotFound();

        existing.Title     = req.Title     ?? existing.Title;
        existing.ContactId = req.ContactId ?? existing.ContactId;
        existing.Value     = req.Value     ?? existing.Value;
        existing.Stage     = req.Stage     ?? existing.Stage;
        existing.CloseDate = req.CloseDate is not null ? DateOnly.Parse(req.CloseDate) : existing.CloseDate;
        existing.Notes     = req.Notes     ?? existing.Notes;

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
