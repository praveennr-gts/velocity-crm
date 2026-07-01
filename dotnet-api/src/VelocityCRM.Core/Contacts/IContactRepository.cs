namespace VelocityCRM.Core.Contacts;

public interface IContactRepository
{
    // ── Core CRUD ──────────────────────────────────────────────────────────────
    Task<(IEnumerable<Contact> Items, int Total)> ListAsync(Guid orgId, ContactListFilter filter);
    Task<ContactDetail?> GetAsync(Guid orgId, Guid id);
    Task<Contact> CreateAsync(Contact contact);
    Task<Contact?> UpdateAsync(Contact contact);
    Task<bool> DeleteAsync(Guid orgId, Guid id);

    // ── Emails ─────────────────────────────────────────────────────────────────
    Task<IEnumerable<ContactEmail>> GetEmailsAsync(Guid contactId);
    Task<ContactEmail> AddEmailAsync(ContactEmail email);
    Task<ContactEmail?> UpdateEmailAsync(ContactEmail email);
    Task<bool> RemoveEmailAsync(Guid orgId, Guid contactId, Guid emailId);
    Task<bool> SetEmailPrimaryAsync(Guid orgId, Guid contactId, Guid emailId);

    // ── Phones ─────────────────────────────────────────────────────────────────
    Task<IEnumerable<ContactPhone>> GetPhonesAsync(Guid contactId);
    Task<ContactPhone> AddPhoneAsync(ContactPhone phone);
    Task<ContactPhone?> UpdatePhoneAsync(ContactPhone phone);
    Task<bool> RemovePhoneAsync(Guid orgId, Guid contactId, Guid phoneId);
    Task<bool> SetPhonePrimaryAsync(Guid orgId, Guid contactId, Guid phoneId);

    // ── Addresses ──────────────────────────────────────────────────────────────
    Task<IEnumerable<ContactAddress>> GetAddressesAsync(Guid contactId);
    Task<ContactAddress> AddAddressAsync(ContactAddress address);
    Task<ContactAddress?> UpdateAddressAsync(ContactAddress address);
    Task<bool> RemoveAddressAsync(Guid orgId, Guid contactId, Guid addressId);

    // ── Notes ──────────────────────────────────────────────────────────────────
    Task<(IEnumerable<ContactNote> Items, int Total)> GetNotesAsync(Guid orgId, string contactId, int from, int to);
    Task<ContactNote> AddNoteAsync(ContactNote note);
    Task<ContactNote?> UpdateNoteAsync(ContactNote note);
    Task<bool> DeleteNoteAsync(Guid orgId, string contactId, Guid noteId);

    // ── Tags ───────────────────────────────────────────────────────────────────
    Task<IEnumerable<TagDefinition>> GetContactTagsAsync(Guid contactId);
    Task<bool> AssignTagAsync(Guid orgId, Guid contactId, Guid tagId, Guid? assignedByAgentId);
    Task<bool> UnassignTagAsync(Guid contactId, Guid tagId);

    // ── Contact types ──────────────────────────────────────────────────────────
    Task<IEnumerable<ContactTypeDef>> GetContactTypesAsync(Guid contactId);
    Task SetContactTypesAsync(Guid orgId, Guid contactId, IEnumerable<Guid> typeIds, Guid? assignedByAgentId);

    // ── Shared agents ──────────────────────────────────────────────────────────
    Task<IEnumerable<ContactSharedAgent>> GetSharedAgentsAsync(Guid contactId);
    Task SetSharedAgentsAsync(Guid orgId, Guid contactId, IEnumerable<Guid> agentIds);

    // ── Family members ─────────────────────────────────────────────────────────
    Task<IEnumerable<ContactFamilyMember>> GetFamilyMembersAsync(Guid contactId);
    Task<ContactFamilyMember> AddFamilyMemberAsync(ContactFamilyMember member);
    Task<ContactFamilyMember?> UpdateFamilyMemberAsync(ContactFamilyMember member);
    Task<bool> DeleteFamilyMemberAsync(Guid orgId, Guid contactId, Guid memberId);
    Task<ContactFamilyMember?> ConvertFamilyMemberAsync(Guid contactId, Guid memberId, Guid convertedContactId);

    // ── Lookups ────────────────────────────────────────────────────────────────
    Task<IEnumerable<TagDefinition>> GetTagDefsAsync(Guid orgId);
    Task<TagDefinition> CreateTagDefAsync(TagDefinition tag);
    Task<bool> DeleteTagDefAsync(Guid orgId, Guid id);
    Task<IEnumerable<ContactTypeDef>> GetTypeDefsAsync(Guid orgId);
    Task<IEnumerable<ContactRelationshipType>> GetRelationshipTypesAsync();
    Task<IEnumerable<ContactStatusDef>> GetStatusDefsAsync(Guid orgId);
    Task<IEnumerable<string>> GetDistinctSourcesAsync(Guid orgId, Guid agentId);

    // ── Household sub-people (people table) ───────────────────────────────────
    Task<IEnumerable<ContactPerson>> GetPeopleAsync(Guid contactId);
    Task<ContactPerson> AddPersonAsync(ContactPerson person);
    Task<ContactPerson?> UpdatePersonAsync(ContactPerson person);
    Task<bool> DeletePersonAsync(Guid contactId, Guid personId);

    // ── Agent update (used by lead reassign side-effect) ──────────────────────
    Task<bool> UpdateAgentAsync(Guid orgId, Guid contactId, Guid agentId);

    // ── Cascade delete sub-resources ──────────────────────────────────────────
    Task CascadeDeleteSubResourcesAsync(Guid orgId, Guid contactId);

    // ── Bulk ───────────────────────────────────────────────────────────────────
    Task<int> BulkUpdateStatusAsync(Guid orgId, IEnumerable<Guid> ids, string status);
    Task<int> BulkReassignAgentAsync(Guid orgId, IEnumerable<Guid> ids, Guid agentId);
    Task<int> BulkAssignTagsAsync(Guid orgId, IEnumerable<Guid> contactIds, IEnumerable<Guid> tagIds);

    // ── Recycle Bin ────────────────────────────────────────────────────────────
    Task<(IEnumerable<TrashItem> Items, int Total)> ListTrashAsync(Guid orgId, Guid agentId, int from, int to);
    Task<Contact?> RestoreContactAsync(Guid orgId, Guid agentId, Guid id);
    Task<bool> PermanentDeleteContactAsync(Guid orgId, Guid agentId, Guid id);

    // ── Merge ──────────────────────────────────────────────────────────────────
    // Executes the merge in one DB transaction: reassigns child records, updates
    // the survivor, logs a merge activity, soft-deletes dupes (deleted_source='merge',
    // excluded from Recycle Bin). Returns the survivor's full detail.
    Task<ContactDetail?> MergeAsync(Guid orgId, Guid agentId, Guid survivorId, Guid[] dupeIds, Contact survivor, PersonMergeItem[]? people = null);
}

public record ContactListFilter(
    int     From           = 0,
    int     To             = 50,
    string? SearchTerm     = null,
    string? Status         = null,
    Guid?   AgentId        = null,
    string  OrderBy        = "created_at",
    bool    OrderAscending = false
);
