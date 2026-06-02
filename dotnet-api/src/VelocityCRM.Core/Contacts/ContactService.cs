using VelocityCRM.Core.Leads;

namespace VelocityCRM.Core.Contacts;

public class ContactService(IContactRepository contacts, ILeadRepository leads) : IContactService
{
    // ── Emails ─────────────────────────────────────────────────────────────────

    public async Task<ContactEmail?> UpdateEmailAsync(Guid orgId, Guid contactId, Guid emailId, string email, string type)
    {
        var e = new ContactEmail { Id = emailId, OrgId = orgId, ContactId = contactId, Email = email, Type = type };
        return await contacts.UpdateEmailAsync(e);
    }

    public async Task<bool> RemoveEmailAsync(Guid orgId, Guid contactId, Guid emailId)
    {
        var all = (await contacts.GetEmailsAsync(contactId)).ToList();
        var target = all.FirstOrDefault(e => e.Id == emailId);
        if (target is null) return false;

        var removed = await contacts.RemoveEmailAsync(orgId, contactId, emailId);
        if (!removed) return false;

        if (target.IsPrimary)
        {
            var next = all.Where(e => e.Id != emailId).MinBy(e => e.CreatedAt);
            if (next is not null)
                await contacts.SetEmailPrimaryAsync(orgId, contactId, next.Id);
        }
        return true;
    }

    public Task<bool> SetEmailPrimaryAsync(Guid orgId, Guid contactId, Guid emailId)
        => contacts.SetEmailPrimaryAsync(orgId, contactId, emailId);

    // ── Phones ─────────────────────────────────────────────────────────────────

    public async Task<ContactPhone?> UpdatePhoneAsync(Guid orgId, Guid contactId, Guid phoneId, string phone, string type)
    {
        var p = new ContactPhone { Id = phoneId, OrgId = orgId, ContactId = contactId, Phone = phone, Type = type };
        return await contacts.UpdatePhoneAsync(p);
    }

    public async Task<bool> RemovePhoneAsync(Guid orgId, Guid contactId, Guid phoneId)
    {
        var all = (await contacts.GetPhonesAsync(contactId)).ToList();
        var target = all.FirstOrDefault(p => p.Id == phoneId);
        if (target is null) return false;

        var removed = await contacts.RemovePhoneAsync(orgId, contactId, phoneId);
        if (!removed) return false;

        if (target.IsPrimary)
        {
            var next = all.Where(p => p.Id != phoneId).MinBy(p => p.CreatedAt);
            if (next is not null)
                await contacts.SetPhonePrimaryAsync(orgId, contactId, next.Id);
        }
        return true;
    }

    public Task<bool> SetPhonePrimaryAsync(Guid orgId, Guid contactId, Guid phoneId)
        => contacts.SetPhonePrimaryAsync(orgId, contactId, phoneId);

    // ── Addresses ──────────────────────────────────────────────────────────────

    public Task<ContactAddress?> UpdateAddressAsync(ContactAddress address)
        => contacts.UpdateAddressAsync(address);

    // ── Delete with cascade ────────────────────────────────────────────────────

    public async Task<bool> DeleteAsync(Guid orgId, Guid id)
    {
        await contacts.CascadeDeleteSubResourcesAsync(orgId, id);
        return await contacts.DeleteAsync(orgId, id);
    }

    // ── Note + lead-activity cross-post ───────────────────────────────────────

    public async Task<ContactNote> AddNoteAsync(ContactNote note)
    {
        var saved = await contacts.AddNoteAsync(note);

        // Only cross-post to leads when contactId is a valid UUID (Fastify numeric IDs
        // won't have a matching lead row in the .NET leads table).
        Lead? lead = null;
        if (Guid.TryParse(note.ContactId, out var contactGuid))
            lead = await leads.FindByContactIdAsync(note.OrgId, contactGuid);

        if (lead is not null)
        {
            await leads.AddActivityAsync(new LeadActivity
            {
                OrgId            = note.OrgId,
                LeadId           = lead.Id,
                ContactId        = contactGuid,
                AgentId          = note.AgentId,
                ActivityTypeCode = 30,   // NoteAdded
                Comments         = note.Content
            });
            await leads.TouchDateLastActiveAsync(note.OrgId, lead.Id);
        }
        return saved;
    }

    // ── Convert contact → lead ────────────────────────────────────────────────

    public async Task<(Lead Lead, bool AlreadyExisted)> ConvertToLeadAsync(Guid orgId, Guid contactId, Guid? agentId)
    {
        var existing = await leads.FindByContactIdAsync(orgId, contactId);
        if (existing is not null) return (existing, true);

        var contact = await contacts.GetAsync(orgId, contactId)
            ?? throw new KeyNotFoundException($"Contact {contactId} not found");

        var lead = await leads.CreateAsync(new Lead
        {
            OrgId         = orgId,
            ContactId     = contactId,
            AgentId       = agentId ?? contact.AgentId,
            Name          = contact.Name,
            Email         = contact.Email,
            Phone         = contact.Phone1,
            Source        = contact.Source,
            Status        = "new",
            LeadStatusKey = "new",
            ReceivedAt    = DateTime.UtcNow
        });

        await leads.AddActivityAsync(new LeadActivity
        {
            OrgId            = orgId,
            LeadId           = lead.Id,
            ContactId        = contactId,
            AgentId          = agentId ?? contact.AgentId,
            ActivityTypeCode = 1000,   // AutoContactConvert
            Comments         = "Contact converted to lead"
        });
        await leads.TouchDateLastActiveAsync(orgId, lead.Id);

        if (contact.Status is null)
        {
            contact.Status = "new";
            await contacts.UpdateAsync(contact);
        }

        return (lead, false);
    }
}
