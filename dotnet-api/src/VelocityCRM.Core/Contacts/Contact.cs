namespace VelocityCRM.Core.Contacts;

public class Contact
{
    // ── Identity ──────────────────────────────────────────────────────────────
    public Guid    Id      { get; set; }
    public Guid    OrgId   { get; set; }
    public Guid?   AgentId { get; set; }

    // ── Display / name ────────────────────────────────────────────────────────
    // `name` is the single display name (Mike's design, synced to/from provider).
    // `first_name` / `last_name` are the split fields added by migration 0015
    // for legacy CRM compatibility. Both patterns coexist on the same row.
    public string  DisplayAs { get; set; } = "person";   // person | company
    public string  Name      { get; set; } = "";          // contacts.name
    public string? FirstName { get; set; }
    public string? LastName  { get; set; }

    // ── Contact info ──────────────────────────────────────────────────────────
    public string? Email     { get; set; }
    public string? Phone1    { get; set; }
    public string? Phone1Type { get; set; }
    public string? Phone2    { get; set; }
    public string? Phone2Type { get; set; }

    // ── Professional ─────────────────────────────────────────────────────────
    public string? Company { get; set; }
    public string? Title   { get; set; }

    // ── Address (flat — Mike's design; normalized sub-table via ContactAddresses) ─
    public string? Address { get; set; }
    public string? City    { get; set; }
    public string? State   { get; set; }
    public string? Zip     { get; set; }
    public string? Country { get; set; }

    // ── CRM fields ────────────────────────────────────────────────────────────
    // `status` maps to contacts.status (free-text after 0019 drops the CHECK).
    // Legacy code uses status keys from contact_status_definitions.
    public string? Status { get; set; }
    public string? Source { get; set; }
    public int     Score  { get; set; } = 50;
    public string? Notes  { get; set; }

    // ── Dates ─────────────────────────────────────────────────────────────────
    public DateOnly?   Birthday     { get; set; }
    public DateOnly?   AddedDate    { get; set; }
    public DateOnly?   LastContact  { get; set; }

    // ── Social ────────────────────────────────────────────────────────────────
    public string? Social     { get; set; }
    public string? SocialType { get; set; }   // website | linkedin | instagram | facebook

    // ── Provider sync ─────────────────────────────────────────────────────────
    public string?  SyncId       { get; set; }
    public string?  ResourceName { get; set; }
    public object?  SyncSource   { get; set; }   // JSONB — provider record snapshot

    // ── Denormalized arrays (read-fast; normalized tables are the write path) ─
    public string[] Types       { get; set; } = [];
    public string[] TagLabels   { get; set; } = [];
    public string[] GroupLabels { get; set; } = [];

    // ── Legacy linking ────────────────────────────────────────────────────────
    public Guid?   ParentContactId { get; set; }
    public string? WebsiteId       { get; set; }   // legacy IdWebsite

    // ── Timestamps ───────────────────────────────────────────────────────────
    public DateTime  CreatedAt { get; set; }
    public DateTime  UpdatedAt { get; set; }
    public DateTime? DeletedAt { get; set; }
}

public class ContactDetail : Contact
{
    public List<ContactEmail>       Emails       { get; set; } = [];
    public List<ContactPhone>       Phones       { get; set; } = [];
    public List<ContactAddress>     Addresses    { get; set; } = [];
    public List<ContactNote>        NoteHistory  { get; set; } = [];
    public List<TagDefinition>      Tags         { get; set; } = [];
    public List<ContactTypeDef>     ContactTypes { get; set; } = [];
    public List<ContactSharedAgent> SharedAgents { get; set; } = [];
    public List<ContactPerson>      People       { get; set; } = [];   // household sub-records
}
