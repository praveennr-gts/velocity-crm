namespace VelocityCRM.Api.Requests.Contacts;

// ── Email ──────────────────────────────────────────────────────────────────────

public record SendEmailRequest(
    string  To,
    string  Subject,
    string  Html,
    string? Cc       = null,
    string? Text     = null,
    Guid?   PersonId = null);

// ── Core CRUD ─────────────────────────────────────────────────────────────────

public record CreateContactRequest(
    // Name — use Name for single-field (Mike's UI) or First/Last for split (legacy form)
    string  Name,
    string? FirstName    = null,
    string? LastName     = null,
    string? DisplayAs    = "person",
    // Contact info
    string? Email        = null,
    string? Phone1       = null,
    string? Phone1Type   = null,
    string? Phone2       = null,
    string? Phone2Type   = null,
    // Professional
    string? Company      = null,
    string? Title        = null,
    // Address (flat)
    string? Address      = null,
    string? City         = null,
    string? State        = null,
    string? Zip          = null,
    string? Country      = null,
    // CRM
    string?   Status     = null,
    string?   Source     = null,
    int       Score      = 50,
    string?   Notes      = null,
    // Dates
    DateOnly? Birthday    = null,
    DateOnly? AddedDate   = null,
    DateOnly? LastContact = null,
    // Social
    string? Social     = null,
    string? SocialType = null,
    // Sync
    string? SyncId       = null,
    string? ResourceName = null,
    // Arrays
    string[]? Types       = null,
    string[]? TagLabels   = null,
    string[]? GroupLabels = null,
    // Legacy / linking
    string? WebsiteId       = null,
    Guid?   AgentId         = null,
    Guid?   ParentContactId = null);

public record UpdateContactRequest(
    string?   Name          = null,
    string?   FirstName     = null,
    string?   LastName      = null,
    string?   DisplayAs     = null,
    string?   Email         = null,
    string?   Phone1        = null,
    string?   Phone1Type    = null,
    string?   Phone2        = null,
    string?   Phone2Type    = null,
    string?   Company       = null,
    string?   Title         = null,
    string?   Address       = null,
    string?   City          = null,
    string?   State         = null,
    string?   Zip           = null,
    string?   Country       = null,
    string?   Status        = null,
    string?   Source        = null,
    int?      Score         = null,
    string?   Notes         = null,
    DateOnly? Birthday      = null,
    DateOnly? AddedDate     = null,
    DateOnly? LastContact   = null,
    string?   Social        = null,
    string?   SocialType    = null,
    string?   SyncId        = null,
    string?   ResourceName  = null,
    string[]? Types         = null,
    string[]? TagLabels     = null,
    string[]? GroupLabels   = null,
    string?   WebsiteId     = null,
    Guid?     AgentId       = null,
    Guid?     ParentContactId = null);

// ── Sub-resource requests ─────────────────────────────────────────────────────

public record AddEmailRequest(string Email, string Type = "Primary", bool IsPrimary = false);
public record UpdateEmailRequest(string Email, string Type = "Primary");

public record AddPhoneRequest(string Phone, string Type = "Mobile", bool IsPrimary = false);
public record UpdatePhoneRequest(string Phone, string Type = "Mobile");

public record AddAddressRequest(
    string? Address1  = null,
    string? Address2  = null,
    string? City      = null,
    string? State     = null,
    string? Zip       = null,
    string? Country   = null,
    string  Type      = "Home",
    bool    IsPrimary = false);

public record NoteBody(string Body, string? Subject = null);

public record SetTypesRequest(IEnumerable<Guid> TypeIds);
public record SetAgentsRequest(IEnumerable<Guid> AgentIds);

// ── Household sub-people ──────────────────────────────────────────────────────

public record PersonRequest(
    string?   Role       = null,   // Primary | Spouse | Family Member | Friend | Other
    string?   Name       = null,
    string?   Email      = null,
    string?   Phone1     = null,
    string?   Phone1Type = null,
    string?   Phone2     = null,
    string?   Phone2Type = null,
    string?   Company    = null,
    string?   Title      = null,
    DateOnly? Birthday   = null,
    string?   Address    = null,
    string?   City       = null,
    string?   State      = null,
    string?   Zip        = null,
    string?   Country    = null,
    string?   Social     = null,
    string?   SocialType = null,
    int       SortOrder  = 0);

// ── Family members (legacy CRM related-contacts) ─────────────────────────────

public record FamilyMemberRequest(
    Guid      RelationshipTypeId,
    string?   FirstName = null,
    string?   LastName  = null,
    string?   Email     = null,
    DateOnly? Birthday  = null,
    string?   Notes     = null);

public record ConvertFamilyMemberRequest(Guid ConvertedContactId);

// ── Tag definitions ───────────────────────────────────────────────────────────

public record CreateTagDefRequest(
    string Key,
    string Name,
    bool IsCompanyTag  = false,
    bool IsRestricted  = false,
    int  SortOrder     = 0);

// ── Bulk ──────────────────────────────────────────────────────────────────────

public record BulkStatusRequest(IEnumerable<Guid> ContactIds, string Status);
public record BulkAgentRequest(IEnumerable<Guid> ContactIds, Guid AgentId);
public record BulkTagsRequest(IEnumerable<Guid> ContactIds, IEnumerable<Guid> TagIds);

// ── Merge ─────────────────────────────────────────────────────────────────────
// MergeFieldsRequest is defined in VelocityCRM.Core.Contacts (ContactMerge.cs)

public record MergeContactRequest(
    IEnumerable<string>             MergeIds,
    VelocityCRM.Core.Contacts.MergeFieldsRequest? Fields = null);
