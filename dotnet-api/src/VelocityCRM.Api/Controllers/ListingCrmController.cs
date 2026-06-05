using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Listings;

namespace VelocityCRM.Api.Controllers;

/// <summary>
/// CRM annotation data on top of ES listings — showings, instructions, notes, expenses.
/// All stored in PostgreSQL; listing identity is the ES document _id string.
/// </summary>
[Route("api/listing-crm")]
public class ListingCrmController(IListingCrmRepository repo) : ApiControllerBase
{
    // ── Showings ──────────────────────────────────────────────────────────────

    [HttpGet("showings")]
    public async Task<IActionResult> GetShowings([FromQuery] string? listingId = null)
        => Ok(await repo.GetShowingsAsync(OrgId, AgentId, listingId));

    [HttpPost("showings")]
    public async Task<IActionResult> CreateShowing([FromBody] ListingShowing s)
    {
        s.OrgId = OrgId; s.AgentId = AgentId;
        return Ok(await repo.CreateShowingAsync(s));
    }

    [HttpPatch("showings/{id:guid}")]
    [HttpPut("showings/{id:guid}")]
    public async Task<IActionResult> UpdateShowing(Guid id, [FromBody] ListingShowing s)
    {
        s.Id = id; s.OrgId = OrgId; s.AgentId = AgentId;
        var updated = await repo.UpdateShowingAsync(s);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpDelete("showings/{id:guid}")]
    public async Task<IActionResult> DeleteShowing(Guid id)
        => await repo.DeleteShowingAsync(OrgId, AgentId, id) ? NoContent() : NotFound();

    // ── Showing instructions ──────────────────────────────────────────────────

    [HttpGet("instructions/{listingId}")]
    public async Task<IActionResult> GetInstruction(string listingId)
    {
        var i = await repo.GetInstructionAsync(OrgId, listingId);
        return i is null ? NotFound() : Ok(i);
    }

    [HttpPut("instructions/{listingId}")]
    public async Task<IActionResult> UpsertInstruction(string listingId, [FromBody] ListingInstruction i)
    {
        i.ListingId = listingId; i.OrgId = OrgId; i.AgentId = AgentId;
        return Ok(await repo.UpsertInstructionAsync(i));
    }

    // ── Notes ─────────────────────────────────────────────────────────────────

    [HttpGet("notes")]
    public async Task<IActionResult> GetNotes([FromQuery] string listingId)
        => Ok(await repo.GetNotesAsync(OrgId, AgentId, listingId));

    [HttpPost("notes")]
    public async Task<IActionResult> CreateNote([FromBody] ListingNote n)
    {
        n.OrgId = OrgId; n.AgentId = AgentId;
        return Ok(await repo.CreateNoteAsync(n));
    }

    [HttpPatch("notes/{id:guid}")]
    public async Task<IActionResult> UpdateNote(Guid id, [FromBody] ListingNote n)
    {
        n.Id = id; n.OrgId = OrgId; n.AgentId = AgentId;
        var updated = await repo.UpdateNoteAsync(n);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpDelete("notes/{id:guid}")]
    public async Task<IActionResult> DeleteNote(Guid id)
        => await repo.DeleteNoteAsync(OrgId, AgentId, id) ? NoContent() : NotFound();

    // ── Expenses ──────────────────────────────────────────────────────────────

    [HttpGet("expenses")]
    public async Task<IActionResult> GetExpenses([FromQuery] string listingId)
        => Ok(await repo.GetExpensesAsync(OrgId, AgentId, listingId));

    [HttpPost("expenses")]
    public async Task<IActionResult> CreateExpense([FromBody] ListingExpense e)
    {
        e.OrgId = OrgId; e.AgentId = AgentId;
        return Ok(await repo.CreateExpenseAsync(e));
    }

    [HttpDelete("expenses/{id:guid}")]
    public async Task<IActionResult> DeleteExpense(Guid id)
        => await repo.DeleteExpenseAsync(OrgId, AgentId, id) ? NoContent() : NotFound();

    [HttpGet("expenses/categories")]
    public IActionResult GetExpenseCategories()
        => Ok(repo.GetExpenseCategories());
}
