using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Api.Requests.Tasks;
using VelocityCRM.Core.Tasks;

namespace VelocityCRM.Api.Controllers;

[Route("api/tasks")]
public class TasksController(ITaskRepository repo) : ApiControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? contactId = null,
        [FromQuery] int     limit     = 100,
        [FromQuery] int     offset    = 0)
    {
        var items = await repo.ListAsync(OrgId, AgentId, contactId, limit, offset);
        return Ok(items);
    }

    [HttpPost]
    [ProducesResponseType(typeof(CrmTask), 201)]
    public async Task<IActionResult> Create([FromBody] CreateTaskRequest req)
    {
        var task = new CrmTask
        {
            OrgId       = OrgId,
            AgentId     = AgentId,
            ContactId   = req.ContactId,
            Title       = req.Title,
            Message     = req.Message,
            DueAt       = req.DueAt       is not null ? DateTime.Parse(req.DueAt).ToUniversalTime()       : null,
            CompletedAt = req.CompletedAt is not null ? DateTime.Parse(req.CompletedAt).ToUniversalTime() : null,
        };
        var created = await repo.CreateAsync(task);
        return StatusCode(201, created);
    }

    [HttpPatch("{id:guid}")]
    [ProducesResponseType(typeof(CrmTask), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateTaskRequest req)
    {
        var existing = await repo.GetAsync(OrgId, AgentId, id);
        if (existing is null) return NotFound();

        existing.Title       = req.Title       ?? existing.Title;
        existing.ContactId   = req.ContactId   ?? existing.ContactId;
        existing.Message     = req.Message     ?? existing.Message;
        existing.DueAt       = req.DueAt       is not null ? DateTime.Parse(req.DueAt).ToUniversalTime()       : existing.DueAt;
        existing.CompletedAt = req.CompletedAt is not null ? DateTime.Parse(req.CompletedAt).ToUniversalTime() : existing.CompletedAt;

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
