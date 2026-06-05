using Dapper;
using VelocityCRM.Core.Listings;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Listings;

public class ListingCrmRepository(DbConnectionFactory factory) : IListingCrmRepository
{
    // ── Showings ──────────────────────────────────────────────────────────────

    public async Task<IEnumerable<ListingShowing>> GetShowingsAsync(
        Guid orgId, Guid agentId, string? listingId)
    {
        using var conn = factory.Create();
        var sql = listingId is null
            ? "SELECT * FROM listing_showings WHERE org_id=@OrgId AND agent_id=@AgentId AND deleted_at IS NULL ORDER BY start_at DESC"
            : "SELECT * FROM listing_showings WHERE org_id=@OrgId AND agent_id=@AgentId AND listing_id=@ListingId AND deleted_at IS NULL ORDER BY start_at DESC";
        return await conn.QueryAsync<ListingShowing>(sql,
            new { OrgId = orgId, AgentId = agentId, ListingId = listingId });
    }

    public async Task<ListingShowing> CreateShowingAsync(ListingShowing s)
    {
        if (s.Id == Guid.Empty) s.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ListingShowing>("""
            INSERT INTO listing_showings
              (id,org_id,agent_id,listing_id,listing_agent_id,contact_id,buyer,start_at,end_at,status,note)
            VALUES
              (@Id,@OrgId,@AgentId,@ListingId,@ListingAgentId,@ContactId,@Buyer,@StartAt,@EndAt,@Status,@Note)
            RETURNING *
            """, s);
    }

    public async Task<ListingShowing?> UpdateShowingAsync(ListingShowing s)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ListingShowing>("""
            UPDATE listing_showings SET
              listing_agent_id=@ListingAgentId, contact_id=@ContactId, buyer=@Buyer,
              start_at=@StartAt, end_at=@EndAt, status=@Status, note=@Note,
              updated_at=NOW()
            WHERE id=@Id AND org_id=@OrgId AND agent_id=@AgentId AND deleted_at IS NULL
            RETURNING *
            """, s);
    }

    public async Task<bool> DeleteShowingAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(
            "UPDATE listing_showings SET deleted_at=NOW() WHERE id=@Id AND org_id=@OrgId AND agent_id=@AgentId AND deleted_at IS NULL",
            new { Id = id, OrgId = orgId, AgentId = agentId }) > 0;
    }

    // ── Instructions ──────────────────────────────────────────────────────────

    public async Task<ListingInstruction?> GetInstructionAsync(Guid orgId, string listingId)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ListingInstruction>(
            "SELECT * FROM listing_instructions WHERE org_id=@OrgId AND listing_id=@ListingId",
            new { OrgId = orgId, ListingId = listingId });
    }

    public async Task<ListingInstruction> UpsertInstructionAsync(ListingInstruction i)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ListingInstruction>("""
            INSERT INTO listing_instructions
              (listing_id,org_id,agent_id,actively_shown,vacant,showing_instruction,entry_instruction,instruction_detail,special_notes)
            VALUES
              (@ListingId,@OrgId,@AgentId,@ActivelyShown,@Vacant,@ShowingInstruction,@EntryInstruction,@InstructionDetail,@SpecialNotes)
            ON CONFLICT (listing_id) DO UPDATE SET
              actively_shown=EXCLUDED.actively_shown, vacant=EXCLUDED.vacant,
              showing_instruction=EXCLUDED.showing_instruction, entry_instruction=EXCLUDED.entry_instruction,
              instruction_detail=EXCLUDED.instruction_detail, special_notes=EXCLUDED.special_notes,
              updated_at=NOW()
            RETURNING *
            """, i);
    }

    // ── Notes ─────────────────────────────────────────────────────────────────

    public async Task<IEnumerable<ListingNote>> GetNotesAsync(
        Guid orgId, Guid agentId, string listingId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ListingNote>(
            "SELECT * FROM listing_notes WHERE org_id=@OrgId AND agent_id=@AgentId AND listing_id=@ListingId AND deleted_at IS NULL ORDER BY created_at DESC",
            new { OrgId = orgId, AgentId = agentId, ListingId = listingId });
    }

    public async Task<ListingNote> CreateNoteAsync(ListingNote n)
    {
        if (n.Id == Guid.Empty) n.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ListingNote>(
            "INSERT INTO listing_notes (id,org_id,agent_id,listing_id,note) VALUES (@Id,@OrgId,@AgentId,@ListingId,@Note) RETURNING *",
            n);
    }

    public async Task<ListingNote?> UpdateNoteAsync(ListingNote n)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ListingNote>(
            "UPDATE listing_notes SET note=@Note,updated_at=NOW() WHERE id=@Id AND org_id=@OrgId AND agent_id=@AgentId AND deleted_at IS NULL RETURNING *",
            n);
    }

    public async Task<bool> DeleteNoteAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(
            "UPDATE listing_notes SET deleted_at=NOW() WHERE id=@Id AND org_id=@OrgId AND agent_id=@AgentId AND deleted_at IS NULL",
            new { Id = id, OrgId = orgId, AgentId = agentId }) > 0;
    }

    // ── Expenses ──────────────────────────────────────────────────────────────

    public async Task<IEnumerable<ListingExpense>> GetExpensesAsync(
        Guid orgId, Guid agentId, string listingId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ListingExpense>(
            "SELECT * FROM listing_expenses WHERE org_id=@OrgId AND agent_id=@AgentId AND listing_id=@ListingId AND deleted_at IS NULL ORDER BY expense_date DESC",
            new { OrgId = orgId, AgentId = agentId, ListingId = listingId });
    }

    public async Task<ListingExpense> CreateExpenseAsync(ListingExpense e)
    {
        if (e.Id == Guid.Empty) e.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ListingExpense>(
            "INSERT INTO listing_expenses (id,org_id,agent_id,listing_id,expense_date,category,amount,comments,attachments) VALUES (@Id,@OrgId,@AgentId,@ListingId,@ExpenseDate,@Category,@Amount,@Comments,@Attachments) RETURNING *",
            e);
    }

    public async Task<bool> DeleteExpenseAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(
            "UPDATE listing_expenses SET deleted_at=NOW() WHERE id=@Id AND org_id=@OrgId AND agent_id=@AgentId AND deleted_at IS NULL",
            new { Id = id, OrgId = orgId, AgentId = agentId }) > 0;
    }

    public IEnumerable<string> GetExpenseCategories() =>
    [
        "Photography", "Staging", "Direct Mail", "Online Advertising",
        "Print Advertising", "Open House", "Website", "Video", "Signs",
        "Cleaning", "Repairs", "Legal", "Other",
    ];
}
