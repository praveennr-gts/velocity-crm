using VelocityCRM.Core.Leads;

namespace VelocityCRM.Core.Contacts;

public interface IContactService
{
    // ── Email sub-resource (with primary-promotion logic) ──────────────────────
    Task<ContactEmail?> UpdateEmailAsync(Guid orgId, Guid contactId, Guid emailId, string email, string type);
    Task<bool> RemoveEmailAsync(Guid orgId, Guid contactId, Guid emailId);
    Task<bool> SetEmailPrimaryAsync(Guid orgId, Guid contactId, Guid emailId);

    // ── Phone sub-resource (with primary-promotion logic) ──────────────────────
    Task<ContactPhone?> UpdatePhoneAsync(Guid orgId, Guid contactId, Guid phoneId, string phone, string type);
    Task<bool> RemovePhoneAsync(Guid orgId, Guid contactId, Guid phoneId);
    Task<bool> SetPhonePrimaryAsync(Guid orgId, Guid contactId, Guid phoneId);

    // ── Address sub-resource ───────────────────────────────────────────────────
    Task<ContactAddress?> UpdateAddressAsync(ContactAddress address);

    // ── Delete with cascade ────────────────────────────────────────────────────
    Task<bool> DeleteAsync(Guid orgId, Guid id);

    // ── Note with lead-activity cross-post ────────────────────────────────────
    Task<ContactNote> AddNoteAsync(ContactNote note);

    // ── Convert contact → lead (idempotent) ───────────────────────────────────
    Task<(Lead Lead, bool AlreadyExisted)> ConvertToLeadAsync(Guid orgId, Guid contactId, Guid? agentId);

    // ── Merge duplicates into a survivor ──────────────────────────────────────
    // Returns null when survivorId is not found in the org.
    // Throws ArgumentException for invalid merge requests (mergeIds includes survivor, all dupes already deleted, etc.).
    Task<ContactDetail?> MergeAsync(Guid orgId, Guid agentId, Guid survivorId, IEnumerable<string> mergeIds, MergeFieldsRequest? fields);
}
