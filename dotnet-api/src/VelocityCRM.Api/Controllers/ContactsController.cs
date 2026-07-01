using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Api.Requests.Contacts;
using VelocityCRM.Api.Responses;
using VelocityCRM.Core.Activities;
using VelocityCRM.Core.Common;
using VelocityCRM.Core.Contacts;

namespace VelocityCRM.Api.Controllers;

/// <summary>Contacts — full lifecycle: CRUD, sub-resources, household people, lookups, bulk ops.</summary>
[Route("api/contacts")]
public class ContactsController(IContactService svc, IContactRepository repo, IContactMailService mail) : ApiControllerBase
{
    // ── Core CRUD ──────────────────────────────────────────────────────────────

    /// <summary>List contacts for the org with search and pagination.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<Contact>), 200)]
    public async Task<IActionResult> List(
        [FromQuery] int     from    = 0,
        [FromQuery] int     to      = 50,
        [FromQuery] string? search  = null,
        [FromQuery] string? status  = null,
        [FromQuery] Guid?   agentId = null,
        [FromQuery] string  orderBy = "created_at",
        [FromQuery] bool    asc     = false)
    {
        var filter = new ContactListFilter(from, to, search, status, agentId, orderBy, asc);
        var (items, total) = await repo.ListAsync(OrgId, filter);
        return Ok(Paged(items, total, from, to));
    }

    /// <summary>Get full contact detail including emails, phones, addresses, tags, types, shared agents, household people.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(ContactDetail), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Get(Guid id)
    {
        var contact = await repo.GetAsync(OrgId, id);
        return contact is null ? NotFound() : Ok(contact);
    }

    /// <summary>Create a new contact.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(Contact), 201)]
    public async Task<IActionResult> Create([FromBody] CreateContactRequest req)
    {
        var contact = new Contact
        {
            OrgId           = OrgId,
            AgentId         = req.AgentId ?? AgentId,
            DisplayAs       = req.DisplayAs    ?? "person",
            Name            = req.Name,
            FirstName       = req.FirstName,
            LastName        = req.LastName,
            Email           = req.Email,
            Phone1          = req.Phone1,
            Phone1Type      = req.Phone1Type,
            Phone2          = req.Phone2,
            Phone2Type      = req.Phone2Type,
            Company         = req.Company,
            Title           = req.Title,
            Address         = req.Address,
            City            = req.City,
            State           = req.State,
            Zip             = req.Zip,
            Country         = req.Country,
            Status          = req.Status,
            Source          = req.Source,
            Score           = req.Score,
            Notes           = req.Notes,
            Birthday        = req.Birthday,
            AddedDate       = req.AddedDate,
            LastContact     = req.LastContact,
            Social          = req.Social,
            SocialType      = req.SocialType,
            SyncId          = req.SyncId,
            ResourceName    = req.ResourceName,
            Types           = req.Types       ?? [],
            TagLabels       = req.TagLabels   ?? [],
            GroupLabels     = req.GroupLabels ?? [],
            WebsiteId       = req.WebsiteId,
            ParentContactId = req.ParentContactId,
        };
        var created = await repo.CreateAsync(contact);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Update contact fields (partial — only supplied fields are changed).</summary>
    [HttpPatch("{id:guid}")]
    [HttpPut("{id:guid}")]
    [ProducesResponseType(typeof(Contact), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateContactRequest req)
    {
        var existing = await repo.GetAsync(OrgId, id);
        if (existing is null) return NotFound();

        existing.DisplayAs       = req.DisplayAs      ?? existing.DisplayAs;
        existing.Name            = req.Name            ?? existing.Name;
        existing.FirstName       = req.FirstName       ?? existing.FirstName;
        existing.LastName        = req.LastName        ?? existing.LastName;
        existing.Email           = req.Email           ?? existing.Email;
        existing.Phone1          = req.Phone1          ?? existing.Phone1;
        existing.Phone1Type      = req.Phone1Type      ?? existing.Phone1Type;
        existing.Phone2          = req.Phone2          ?? existing.Phone2;
        existing.Phone2Type      = req.Phone2Type      ?? existing.Phone2Type;
        existing.Company         = req.Company         ?? existing.Company;
        existing.Title           = req.Title           ?? existing.Title;
        existing.Address         = req.Address         ?? existing.Address;
        existing.City            = req.City            ?? existing.City;
        existing.State           = req.State           ?? existing.State;
        existing.Zip             = req.Zip             ?? existing.Zip;
        existing.Country         = req.Country         ?? existing.Country;
        existing.Status          = req.Status          ?? existing.Status;
        existing.Source          = req.Source          ?? existing.Source;
        existing.Score           = req.Score           ?? existing.Score;
        existing.Notes           = req.Notes           ?? existing.Notes;
        existing.Birthday        = req.Birthday        ?? existing.Birthday;
        existing.AddedDate       = req.AddedDate       ?? existing.AddedDate;
        existing.LastContact     = req.LastContact     ?? existing.LastContact;
        existing.Social          = req.Social          ?? existing.Social;
        existing.SocialType      = req.SocialType      ?? existing.SocialType;
        existing.SyncId          = req.SyncId          ?? existing.SyncId;
        existing.ResourceName    = req.ResourceName    ?? existing.ResourceName;
        existing.Types           = req.Types           ?? existing.Types;
        existing.TagLabels       = req.TagLabels       ?? existing.TagLabels;
        existing.GroupLabels     = req.GroupLabels     ?? existing.GroupLabels;
        existing.WebsiteId       = req.WebsiteId       ?? existing.WebsiteId;
        existing.AgentId         = req.AgentId         ?? existing.AgentId;
        existing.ParentContactId = req.ParentContactId ?? existing.ParentContactId;

        var updated = await repo.UpdateAsync(existing);
        return updated is null ? NotFound() : Ok(updated);
    }

    /// <summary>Soft-delete a contact.</summary>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Delete(Guid id)
    {
        var deleted = await svc.DeleteAsync(OrgId, id);
        return deleted ? NoContent() : NotFound();
    }

    /// <summary>Queue an outbound email and log it as a CRM activity.</summary>
    [HttpPost("{id:guid}/send-email")]
    [ProducesResponseType(typeof(Activity), 201)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> SendEmail(Guid id, [FromBody] SendEmailRequest req)
    {
        var activity = await mail.SendEmailAsync(
            OrgId, AgentId, id, req.PersonId,
            req.To, req.Cc, req.Subject, req.Html, req.Text);

        return activity is null ? NotFound() : StatusCode(201, activity);
    }

    /// <summary>Convert an existing contact to a lead (idempotent — returns existing lead if already converted).</summary>
    [HttpPost("{id:guid}/convert-to-lead")]
    [ProducesResponseType(typeof(ConvertToLeadResponse), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> ConvertToLead(Guid id)
    {
        try
        {
            var (lead, existed) = await svc.ConvertToLeadAsync(OrgId, id, AgentId);
            return Ok(new ConvertToLeadResponse(lead, existed));
        }
        catch (KeyNotFoundException)
        {
            return NotFound();
        }
    }

    // ── Household sub-people (people table) ───────────────────────────────────

    /// <summary>List sub-people within a household/company contact.</summary>
    [HttpGet("{id:guid}/people")]
    [ProducesResponseType(typeof(IEnumerable<ContactPerson>), 200)]
    public async Task<IActionResult> GetPeople(Guid id)
        => Ok(await repo.GetPeopleAsync(id));

    [HttpPost("{id:guid}/people")]
    [ProducesResponseType(typeof(ContactPerson), 201)]
    public async Task<IActionResult> AddPerson(Guid id, [FromBody] PersonRequest req)
    {
        var person = new ContactPerson
        {
            ContactId  = id,
            Role       = req.Role,
            Name       = req.Name,
            Email      = req.Email,
            Phone1     = req.Phone1,
            Phone1Type = req.Phone1Type,
            Phone2     = req.Phone2,
            Phone2Type = req.Phone2Type,
            Company    = req.Company,
            Title      = req.Title,
            Birthday   = req.Birthday,
            Address    = req.Address,
            City       = req.City,
            State      = req.State,
            Zip        = req.Zip,
            Country    = req.Country,
            Social     = req.Social,
            SocialType = req.SocialType,
            SortOrder  = req.SortOrder,
        };
        return Ok(await repo.AddPersonAsync(person));
    }

    [HttpPatch("{id:guid}/people/{personId:guid}")]
    [HttpPut("{id:guid}/people/{personId:guid}")]
    [ProducesResponseType(typeof(ContactPerson), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> UpdatePerson(Guid id, Guid personId, [FromBody] PersonRequest req)
    {
        var person = new ContactPerson
        {
            Id         = personId,
            ContactId  = id,
            Role       = req.Role,
            Name       = req.Name,
            Email      = req.Email,
            Phone1     = req.Phone1,
            Phone1Type = req.Phone1Type,
            Phone2     = req.Phone2,
            Phone2Type = req.Phone2Type,
            Company    = req.Company,
            Title      = req.Title,
            Birthday   = req.Birthday,
            Address    = req.Address,
            City       = req.City,
            State      = req.State,
            Zip        = req.Zip,
            Country    = req.Country,
            Social     = req.Social,
            SocialType = req.SocialType,
            SortOrder  = req.SortOrder,
        };
        var updated = await repo.UpdatePersonAsync(person);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpDelete("{id:guid}/people/{personId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> DeletePerson(Guid id, Guid personId)
    {
        var deleted = await repo.DeletePersonAsync(id, personId);
        return deleted ? NoContent() : NotFound();
    }

    // ── Emails ─────────────────────────────────────────────────────────────────

    [HttpGet("{id:guid}/emails")]
    [ProducesResponseType(typeof(IEnumerable<ContactEmail>), 200)]
    public async Task<IActionResult> GetEmails(Guid id)
        => Ok(await repo.GetEmailsAsync(id));

    [HttpPost("{id:guid}/emails")]
    [ProducesResponseType(typeof(ContactEmail), 201)]
    public async Task<IActionResult> AddEmail(Guid id, [FromBody] AddEmailRequest req)
    {
        var email = new ContactEmail { OrgId = OrgId, ContactId = id, Email = req.Email, Type = req.Type, IsPrimary = req.IsPrimary };
        return Ok(await repo.AddEmailAsync(email));
    }

    [HttpPut("{id:guid}/emails/{emailId:guid}")]
    [ProducesResponseType(typeof(ContactEmail), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> UpdateEmail(Guid id, Guid emailId, [FromBody] UpdateEmailRequest req)
    {
        var updated = await svc.UpdateEmailAsync(OrgId, id, emailId, req.Email, req.Type);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpPut("{id:guid}/emails/{emailId:guid}/primary")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> SetEmailPrimary(Guid id, Guid emailId)
    {
        var ok = await svc.SetEmailPrimaryAsync(OrgId, id, emailId);
        return ok ? NoContent() : NotFound();
    }

    [HttpDelete("{id:guid}/emails/{emailId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> RemoveEmail(Guid id, Guid emailId)
    {
        var removed = await svc.RemoveEmailAsync(OrgId, id, emailId);
        return removed ? NoContent() : NotFound();
    }

    // ── Phones ─────────────────────────────────────────────────────────────────

    [HttpGet("{id:guid}/phones")]
    [ProducesResponseType(typeof(IEnumerable<ContactPhone>), 200)]
    public async Task<IActionResult> GetPhones(Guid id)
        => Ok(await repo.GetPhonesAsync(id));

    [HttpPost("{id:guid}/phones")]
    [ProducesResponseType(typeof(ContactPhone), 201)]
    public async Task<IActionResult> AddPhone(Guid id, [FromBody] AddPhoneRequest req)
    {
        var phone = new ContactPhone { OrgId = OrgId, ContactId = id, Phone = req.Phone, Type = req.Type, IsPrimary = req.IsPrimary };
        return Ok(await repo.AddPhoneAsync(phone));
    }

    [HttpPut("{id:guid}/phones/{phoneId:guid}")]
    [ProducesResponseType(typeof(ContactPhone), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> UpdatePhone(Guid id, Guid phoneId, [FromBody] UpdatePhoneRequest req)
    {
        var updated = await svc.UpdatePhoneAsync(OrgId, id, phoneId, req.Phone, req.Type);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpPut("{id:guid}/phones/{phoneId:guid}/primary")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> SetPhonePrimary(Guid id, Guid phoneId)
    {
        var ok = await svc.SetPhonePrimaryAsync(OrgId, id, phoneId);
        return ok ? NoContent() : NotFound();
    }

    [HttpDelete("{id:guid}/phones/{phoneId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> RemovePhone(Guid id, Guid phoneId)
    {
        var removed = await svc.RemovePhoneAsync(OrgId, id, phoneId);
        return removed ? NoContent() : NotFound();
    }

    // ── Addresses ──────────────────────────────────────────────────────────────

    [HttpGet("{id:guid}/addresses")]
    [ProducesResponseType(typeof(IEnumerable<ContactAddress>), 200)]
    public async Task<IActionResult> GetAddresses(Guid id)
        => Ok(await repo.GetAddressesAsync(id));

    [HttpPost("{id:guid}/addresses")]
    [ProducesResponseType(typeof(ContactAddress), 201)]
    public async Task<IActionResult> AddAddress(Guid id, [FromBody] AddAddressRequest req)
    {
        var addr = new ContactAddress
        {
            OrgId = OrgId, ContactId = id,
            Address1 = req.Address1, Address2 = req.Address2,
            City = req.City, State = req.State, Zip = req.Zip, Country = req.Country,
            Type = req.Type, IsPrimary = req.IsPrimary,
        };
        return Ok(await repo.AddAddressAsync(addr));
    }

    [HttpPut("{id:guid}/addresses/{addressId:guid}")]
    [ProducesResponseType(typeof(ContactAddress), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> UpdateAddress(Guid id, Guid addressId, [FromBody] AddAddressRequest req)
    {
        var addr = new ContactAddress
        {
            Id = addressId, OrgId = OrgId, ContactId = id,
            Address1 = req.Address1, Address2 = req.Address2,
            City = req.City, State = req.State, Zip = req.Zip, Country = req.Country,
            Type = req.Type, IsPrimary = req.IsPrimary,
        };
        var updated = await svc.UpdateAddressAsync(addr);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpDelete("{id:guid}/addresses/{addressId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> RemoveAddress(Guid id, Guid addressId)
    {
        var removed = await repo.RemoveAddressAsync(OrgId, id, addressId);
        return removed ? NoContent() : NotFound();
    }

    // ── Notes ──────────────────────────────────────────────────────────────────

    [HttpGet("{id}/notes")]
    [ProducesResponseType(typeof(PagedResult<ContactNote>), 200)]
    public async Task<IActionResult> GetNotes(string id, [FromQuery] int from = 0, [FromQuery] int to = 20)
    {
        var (items, total) = await repo.GetNotesAsync(OrgId, id, from, to);
        return Ok(Paged(items, total, from, to));
    }

    [HttpPost("{id}/notes")]
    [ProducesResponseType(typeof(ContactNote), 201)]
    public async Task<IActionResult> AddNote(string id, [FromBody] NoteBody req)
    {
        var note = new ContactNote { OrgId = OrgId, ContactId = id, AgentId = AgentId, Body = req.Body, Subject = req.Subject };
        return Ok(await svc.AddNoteAsync(note));
    }

    [HttpPut("{id}/notes/{noteId:guid}")]
    [ProducesResponseType(typeof(ContactNote), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> UpdateNote(string id, Guid noteId, [FromBody] NoteBody req)
    {
        var updated = await repo.UpdateNoteAsync(new ContactNote { Id = noteId, OrgId = OrgId, ContactId = id, Body = req.Body, Subject = req.Subject });
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpDelete("{id}/notes/{noteId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> DeleteNote(string id, Guid noteId)
    {
        var deleted = await repo.DeleteNoteAsync(OrgId, id, noteId);
        return deleted ? NoContent() : NotFound();
    }

    // ── Tags ───────────────────────────────────────────────────────────────────

    [HttpGet("{id:guid}/tags")]
    [ProducesResponseType(typeof(IEnumerable<TagDefinition>), 200)]
    public async Task<IActionResult> GetTags(Guid id)
        => Ok(await repo.GetContactTagsAsync(id));

    [HttpPost("{id:guid}/tags/{tagId:guid}")]
    [ProducesResponseType(204)]
    public async Task<IActionResult> AssignTag(Guid id, Guid tagId)
    {
        await repo.AssignTagAsync(OrgId, id, tagId, AgentId);
        return NoContent();
    }

    [HttpDelete("{id:guid}/tags/{tagId:guid}")]
    [ProducesResponseType(204)]
    public async Task<IActionResult> UnassignTag(Guid id, Guid tagId)
    {
        await repo.UnassignTagAsync(id, tagId);
        return NoContent();
    }

    // ── Contact types ──────────────────────────────────────────────────────────

    [HttpGet("{id:guid}/types")]
    [ProducesResponseType(typeof(IEnumerable<ContactTypeDef>), 200)]
    public async Task<IActionResult> GetTypes(Guid id)
        => Ok(await repo.GetContactTypesAsync(id));

    [HttpPut("{id:guid}/types")]
    [ProducesResponseType(204)]
    public async Task<IActionResult> SetTypes(Guid id, [FromBody] SetTypesRequest req)
    {
        await repo.SetContactTypesAsync(OrgId, id, req.TypeIds, AgentId);
        return NoContent();
    }

    // ── Shared agents ──────────────────────────────────────────────────────────

    [HttpGet("{id:guid}/shared-agents")]
    [ProducesResponseType(typeof(IEnumerable<ContactSharedAgent>), 200)]
    public async Task<IActionResult> GetSharedAgents(Guid id)
        => Ok(await repo.GetSharedAgentsAsync(id));

    [HttpPut("{id:guid}/shared-agents")]
    [ProducesResponseType(204)]
    public async Task<IActionResult> SetSharedAgents(Guid id, [FromBody] SetAgentsRequest req)
    {
        await repo.SetSharedAgentsAsync(OrgId, id, req.AgentIds);
        return NoContent();
    }

    // ── Family members (legacy related-contacts) ───────────────────────────────

    [HttpGet("{id:guid}/family")]
    [ProducesResponseType(typeof(IEnumerable<ContactFamilyMember>), 200)]
    public async Task<IActionResult> GetFamilyMembers(Guid id)
        => Ok(await repo.GetFamilyMembersAsync(id));

    [HttpPost("{id:guid}/family")]
    [ProducesResponseType(typeof(ContactFamilyMember), 201)]
    public async Task<IActionResult> AddFamilyMember(Guid id, [FromBody] FamilyMemberRequest req)
    {
        var m = new ContactFamilyMember
        {
            OrgId = OrgId, ContactId = id,
            RelationshipTypeId = req.RelationshipTypeId,
            FirstName = req.FirstName, LastName = req.LastName,
            Email = req.Email, Birthday = req.Birthday, Notes = req.Notes,
        };
        return Ok(await repo.AddFamilyMemberAsync(m));
    }

    [HttpPut("{id:guid}/family/{memberId:guid}")]
    [ProducesResponseType(typeof(ContactFamilyMember), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> UpdateFamilyMember(Guid id, Guid memberId, [FromBody] FamilyMemberRequest req)
    {
        var m = new ContactFamilyMember
        {
            Id = memberId, OrgId = OrgId, ContactId = id,
            RelationshipTypeId = req.RelationshipTypeId,
            FirstName = req.FirstName, LastName = req.LastName,
            Email = req.Email, Birthday = req.Birthday, Notes = req.Notes,
        };
        var updated = await repo.UpdateFamilyMemberAsync(m);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpDelete("{id:guid}/family/{memberId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> DeleteFamilyMember(Guid id, Guid memberId)
    {
        var deleted = await repo.DeleteFamilyMemberAsync(OrgId, id, memberId);
        return deleted ? NoContent() : NotFound();
    }

    /// <summary>Promote a family member record to a full contact.</summary>
    [HttpPost("{id:guid}/family/{memberId:guid}/convert")]
    [ProducesResponseType(typeof(ContactFamilyMember), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> ConvertFamilyMember(Guid id, Guid memberId, [FromBody] ConvertFamilyMemberRequest req)
    {
        var updated = await repo.ConvertFamilyMemberAsync(id, memberId, req.ConvertedContactId);
        return updated is null ? NotFound() : Ok(updated);
    }

    // ── Lookups ────────────────────────────────────────────────────────────────

    [HttpGet("lookup/tags")]
    [ProducesResponseType(typeof(IEnumerable<TagDefinition>), 200)]
    public async Task<IActionResult> GetTagDefs()
        => Ok(await repo.GetTagDefsAsync(OrgId));

    [HttpPost("lookup/tags")]
    [ProducesResponseType(typeof(TagDefinition), 201)]
    public async Task<IActionResult> CreateTagDef([FromBody] CreateTagDefRequest req)
    {
        var tag = new TagDefinition
        {
            OrgId = OrgId, Key = req.Key, Name = req.Name,
            IsCompanyTag = req.IsCompanyTag, IsRestricted = req.IsRestricted, SortOrder = req.SortOrder,
        };
        return Ok(await repo.CreateTagDefAsync(tag));
    }

    [HttpDelete("lookup/tags/{tagId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> DeleteTagDef(Guid tagId)
    {
        var deleted = await repo.DeleteTagDefAsync(OrgId, tagId);
        return deleted ? NoContent() : NotFound();
    }

    [HttpGet("lookup/types")]
    [ProducesResponseType(typeof(IEnumerable<ContactTypeDef>), 200)]
    public async Task<IActionResult> GetTypeDefs()
        => Ok(await repo.GetTypeDefsAsync(OrgId));

    [HttpGet("lookup/relationship-types")]
    [ProducesResponseType(typeof(IEnumerable<ContactRelationshipType>), 200)]
    public async Task<IActionResult> GetRelationshipTypes()
        => Ok(await repo.GetRelationshipTypesAsync());

    [HttpGet("lookup/statuses")]
    [ProducesResponseType(typeof(IEnumerable<ContactStatusDef>), 200)]
    public async Task<IActionResult> GetStatusDefs()
        => Ok(await repo.GetStatusDefsAsync(OrgId));

    [HttpGet("lookup/sources")]
    [ProducesResponseType(200)]
    public async Task<IActionResult> GetSources()
    {
        var sources = (await repo.GetDistinctSourcesAsync(OrgId, AgentId)).ToList();
        return Ok(sources.Select((s, i) => new { id = $"source-{s}", key = s, name = s, sortOrder = i }));
    }

    // ── Recycle Bin ────────────────────────────────────────────────────────────

    /// <summary>List soft-deleted contacts and individually-deleted household people.</summary>
    [HttpGet("trash")]
    [ProducesResponseType(200)]
    public async Task<IActionResult> ListTrash(
        [FromQuery] int from = 0,
        [FromQuery] int to   = 50)
    {
        var (items, total) = await repo.ListTrashAsync(OrgId, AgentId, from, to);
        return Ok(new { items, total });
    }

    /// <summary>Restore a soft-deleted contact back to the active list.</summary>
    [HttpPost("{id:guid}/restore")]
    [ProducesResponseType(typeof(Contact), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> RestoreContact(Guid id)
    {
        var restored = await repo.RestoreContactAsync(OrgId, AgentId, id);
        return restored is null ? NotFound() : Ok(restored);
    }

    /// <summary>Permanently hard-delete a soft-deleted contact. Idempotent — 204 even when already gone.</summary>
    [HttpDelete("{id:guid}/permanent")]
    [ProducesResponseType(204)]
    public async Task<IActionResult> PermanentDeleteContact(Guid id)
    {
        await repo.PermanentDeleteContactAsync(OrgId, AgentId, id);
        return NoContent();
    }

    // ── Merge ──────────────────────────────────────────────────────────────────

    /// <summary>
    /// Merge one or more duplicate contacts into a survivor.
    /// In one transaction: reassigns activities/notes/deals/tasks/people from each
    /// mergeId to survivorId, applies the agent's resolved field choices, then
    /// soft-deletes the dupes (recoverable via Recycle Bin).
    /// Already-soft-deleted mergeIds are skipped (idempotent).
    /// </summary>
    [HttpPost("{id:guid}/merge")]
    [ProducesResponseType(typeof(ContactDetail), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Merge(Guid id, [FromBody] MergeContactRequest req)
    {
        try
        {
            var result = await svc.MergeAsync(OrgId, AgentId, id, req.MergeIds, req.Fields);
            return result is null ? NotFound() : Ok(result);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { error = ex.Message });
        }
    }

    // ── Bulk ───────────────────────────────────────────────────────────────────

    [HttpPost("bulk/status")]
    [ProducesResponseType(typeof(BulkUpdateResult), 200)]
    public async Task<IActionResult> BulkStatus([FromBody] BulkStatusRequest req)
    {
        var count = await repo.BulkUpdateStatusAsync(OrgId, req.ContactIds, req.Status);
        return Ok(new BulkUpdateResult(count));
    }

    [HttpPost("bulk/agent")]
    [ProducesResponseType(typeof(BulkUpdateResult), 200)]
    public async Task<IActionResult> BulkAgent([FromBody] BulkAgentRequest req)
    {
        var count = await repo.BulkReassignAgentAsync(OrgId, req.ContactIds, req.AgentId);
        return Ok(new BulkUpdateResult(count));
    }

    [HttpPost("bulk/tags")]
    [ProducesResponseType(typeof(BulkAssignResult), 200)]
    public async Task<IActionResult> BulkTags([FromBody] BulkTagsRequest req)
    {
        var count = await repo.BulkAssignTagsAsync(OrgId, req.ContactIds, req.TagIds);
        return Ok(new BulkAssignResult(count));
    }
}
