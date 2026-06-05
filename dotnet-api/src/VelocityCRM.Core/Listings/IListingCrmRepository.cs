namespace VelocityCRM.Core.Listings;

public interface IListingCrmRepository
{
    // ── Showings ──────────────────────────────────────────────────────────────
    Task<IEnumerable<ListingShowing>> GetShowingsAsync(Guid orgId, Guid agentId, string? listingId);
    Task<ListingShowing>  CreateShowingAsync(ListingShowing s);
    Task<ListingShowing?> UpdateShowingAsync(ListingShowing s);
    Task<bool>            DeleteShowingAsync(Guid orgId, Guid agentId, Guid id);

    // ── Instructions ──────────────────────────────────────────────────────────
    Task<ListingInstruction?> GetInstructionAsync(Guid orgId, string listingId);
    Task<ListingInstruction>  UpsertInstructionAsync(ListingInstruction i);

    // ── Notes ─────────────────────────────────────────────────────────────────
    Task<IEnumerable<ListingNote>> GetNotesAsync(Guid orgId, Guid agentId, string listingId);
    Task<ListingNote>  CreateNoteAsync(ListingNote n);
    Task<ListingNote?> UpdateNoteAsync(ListingNote n);
    Task<bool>         DeleteNoteAsync(Guid orgId, Guid agentId, Guid id);

    // ── Expenses ──────────────────────────────────────────────────────────────
    Task<IEnumerable<ListingExpense>> GetExpensesAsync(Guid orgId, Guid agentId, string listingId);
    Task<ListingExpense> CreateExpenseAsync(ListingExpense e);
    Task<bool>           DeleteExpenseAsync(Guid orgId, Guid agentId, Guid id);
    IEnumerable<string>  GetExpenseCategories();
}
