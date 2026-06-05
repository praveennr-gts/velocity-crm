namespace VelocityCRM.Core.Listings;

// ── Showing event ─────────────────────────────────────────────────────────────

public class ListingShowing
{
    public Guid    Id              { get; set; }
    public Guid    OrgId           { get; set; }
    public Guid    AgentId         { get; set; }
    public string  ListingId       { get; set; } = "";  // ES document _id
    public string? ListingAgentId  { get; set; }
    public Guid?   ContactId       { get; set; }        // showing agent contact
    public string? Buyer           { get; set; }
    public DateTime StartAt        { get; set; }
    public DateTime EndAt          { get; set; }
    public int     Status          { get; set; } = 0;
    public string? Note            { get; set; }
    public DateTime CreatedAt      { get; set; }
    public DateTime UpdatedAt      { get; set; }
    public DateTime? DeletedAt     { get; set; }
}

// ── Showing instructions ──────────────────────────────────────────────────────

public class ListingInstruction
{
    public string   ListingId           { get; set; } = "";
    public Guid     OrgId               { get; set; }
    public Guid     AgentId             { get; set; }
    public bool     ActivelyShown       { get; set; } = true;
    public bool     Vacant              { get; set; } = false;
    public int?     ShowingInstruction  { get; set; }
    public int?     EntryInstruction    { get; set; }
    public string?  InstructionDetail   { get; set; }
    public string?  SpecialNotes        { get; set; }
    public DateTime UpdatedAt           { get; set; }
}

// ── Listing note ──────────────────────────────────────────────────────────────

public class ListingNote
{
    public Guid    Id        { get; set; }
    public Guid    OrgId     { get; set; }
    public Guid    AgentId   { get; set; }
    public string  ListingId { get; set; } = "";
    public string  Note      { get; set; } = "";
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? DeletedAt { get; set; }
}

// ── Listing expense ───────────────────────────────────────────────────────────

public class ListingExpense
{
    public Guid     Id          { get; set; }
    public Guid     OrgId       { get; set; }
    public Guid     AgentId     { get; set; }
    public string   ListingId   { get; set; } = "";
    public DateOnly ExpenseDate { get; set; }
    public string   Category    { get; set; } = "";
    public decimal  Amount      { get; set; }
    public string?  Comments    { get; set; }
    public string?  Attachments { get; set; }
    public DateTime CreatedAt   { get; set; }
    public DateTime? DeletedAt  { get; set; }
}
