using Dapper;
using VelocityCRM.Core.Contacts;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Contacts;

public class ContactRepository(DbConnectionFactory factory) : IContactRepository
{
    private static class Sql
    {
        // ── Core CRUD ──────────────────────────────────────────────────────────────
        internal static string BuildList(string orderByCol, string dir) => $"""
            SELECT *, COUNT(*) OVER() AS total_count
            FROM contacts
            WHERE org_id = @OrgId
              AND deleted_at IS NULL
              AND (@SearchTerm IS NULL OR search_tsv @@ plainto_tsquery('english', @SearchTerm))
              AND (@Status  IS NULL OR status   = @Status)
              AND (@AgentId IS NULL OR agent_id = @AgentId)
            ORDER BY {orderByCol} {dir}
            LIMIT @Take OFFSET @Skip
            """;

        internal const string Get = """
            SELECT * FROM contacts WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL;
            SELECT * FROM contact_emails    WHERE contact_id = @Id ORDER BY is_primary DESC;
            SELECT * FROM contact_phones    WHERE contact_id = @Id ORDER BY is_primary DESC;
            SELECT * FROM contact_addresses WHERE contact_id = @Id ORDER BY is_primary DESC;
            SELECT td.* FROM tag_definitions td
              JOIN contact_tags ct ON td.id = ct.tag_id
              WHERE ct.contact_id = @Id AND ct.is_active = true
              ORDER BY td.sort_order;
            SELECT ctd.* FROM contact_type_definitions ctd
              JOIN contact_contact_types cct ON ctd.id = cct.contact_type_id
              WHERE cct.contact_id = @Id
              ORDER BY ctd.sort_order;
            SELECT * FROM contact_shared_agents WHERE contact_id = @Id ORDER BY date_assigned DESC;
            SELECT * FROM people WHERE contact_id = @Id AND deleted_at IS NULL ORDER BY sort_order, created_at;
            """;

        internal const string Create = """
            INSERT INTO contacts
              (id, org_id, agent_id,
               display_as, name, first_name, last_name,
               email, phone1, phone1_type, phone2, phone2_type,
               company, title,
               address, city, state, zip, country,
               status, source, score, notes,
               birthday, added_date, last_contact,
               social, social_type,
               sync_id, resource_name,
               types, tag_labels, group_labels,
               parent_contact_id, website_id)
            VALUES
              (@Id, @OrgId, @AgentId,
               @DisplayAs, @Name, @FirstName, @LastName,
               @Email, @Phone1, @Phone1Type, @Phone2, @Phone2Type,
               @Company, @Title,
               @Address, @City, @State, @Zip, @Country,
               @Status, @Source, @Score, @Notes,
               @Birthday, @AddedDate, @LastContact,
               @Social, @SocialType,
               @SyncId, @ResourceName,
               @Types, @TagLabels, @GroupLabels,
               @ParentContactId, @WebsiteId)
            RETURNING *
            """;

        internal const string Update = """
            UPDATE contacts SET
              agent_id          = @AgentId,
              display_as        = @DisplayAs,
              name              = @Name,
              first_name        = @FirstName,
              last_name         = @LastName,
              email             = @Email,
              phone1            = @Phone1,
              phone1_type       = @Phone1Type,
              phone2            = @Phone2,
              phone2_type       = @Phone2Type,
              company           = @Company,
              title             = @Title,
              address           = @Address,
              city              = @City,
              state             = @State,
              zip               = @Zip,
              country           = @Country,
              status            = @Status,
              source            = @Source,
              score             = @Score,
              notes             = @Notes,
              birthday          = @Birthday,
              added_date        = @AddedDate,
              last_contact      = @LastContact,
              social            = @Social,
              social_type       = @SocialType,
              sync_id           = @SyncId,
              resource_name     = @ResourceName,
              types             = @Types,
              tag_labels        = @TagLabels,
              group_labels      = @GroupLabels,
              parent_contact_id = @ParentContactId,
              website_id        = @WebsiteId
            WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL
            RETURNING *
            """;

        internal const string Delete = """
            UPDATE contacts SET deleted_at = now()
            WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL
            """;

        // ── Emails ─────────────────────────────────────────────────────────────────
        internal const string GetEmails = """
            SELECT * FROM contact_emails
            WHERE contact_id = @Id ORDER BY is_primary DESC
            """;

        internal const string AddEmail = """
            INSERT INTO contact_emails (id, org_id, contact_id, email, type, is_primary)
            VALUES (@Id, @OrgId, @ContactId, @Email, @Type, @IsPrimary)
            RETURNING *
            """;

        internal const string UpdateEmail = """
            UPDATE contact_emails SET email = @Email, type = @Type
            WHERE id = @Id AND contact_id = @ContactId AND org_id = @OrgId
            RETURNING *
            """;

        internal const string RemoveEmail = """
            DELETE FROM contact_emails
            WHERE id = @EmailId AND contact_id = @ContactId AND org_id = @OrgId
            """;

        internal const string SetEmailPrimary = """
            UPDATE contact_emails SET is_primary = false
            WHERE contact_id = @ContactId AND org_id = @OrgId;
            UPDATE contact_emails SET is_primary = true
            WHERE id = @EmailId AND contact_id = @ContactId AND org_id = @OrgId
            """;

        // ── Phones ─────────────────────────────────────────────────────────────────
        internal const string GetPhones = """
            SELECT * FROM contact_phones
            WHERE contact_id = @Id ORDER BY is_primary DESC
            """;

        internal const string AddPhone = """
            INSERT INTO contact_phones (id, org_id, contact_id, phone, type, is_primary)
            VALUES (@Id, @OrgId, @ContactId, @Phone, @Type, @IsPrimary)
            RETURNING *
            """;

        internal const string UpdatePhone = """
            UPDATE contact_phones SET phone = @Phone, type = @Type
            WHERE id = @Id AND contact_id = @ContactId AND org_id = @OrgId
            RETURNING *
            """;

        internal const string RemovePhone = """
            DELETE FROM contact_phones
            WHERE id = @PhoneId AND contact_id = @ContactId AND org_id = @OrgId
            """;

        internal const string SetPhonePrimary = """
            UPDATE contact_phones SET is_primary = false
            WHERE contact_id = @ContactId AND org_id = @OrgId;
            UPDATE contact_phones SET is_primary = true
            WHERE id = @PhoneId AND contact_id = @ContactId AND org_id = @OrgId
            """;

        // ── Addresses ──────────────────────────────────────────────────────────────
        internal const string GetAddresses = """
            SELECT * FROM contact_addresses
            WHERE contact_id = @Id ORDER BY is_primary DESC
            """;

        internal const string AddAddress = """
            INSERT INTO contact_addresses
              (id, org_id, contact_id, type, address1, address2, city, state, zip, country, is_primary)
            VALUES
              (@Id, @OrgId, @ContactId, @Type, @Address1, @Address2, @City, @State, @Zip, @Country, @IsPrimary)
            RETURNING *
            """;

        internal const string UpdateAddress = """
            UPDATE contact_addresses SET
              type = @Type, address1 = @Address1, address2 = @Address2,
              city = @City, state = @State, zip = @Zip, country = @Country,
              is_primary = @IsPrimary
            WHERE id = @Id AND contact_id = @ContactId AND org_id = @OrgId
            RETURNING *
            """;

        internal const string RemoveAddress = """
            DELETE FROM contact_addresses
            WHERE id = @AddressId AND contact_id = @ContactId AND org_id = @OrgId
            """;

        internal const string UpdateAgent = """
            UPDATE contacts SET agent_id = @AgentId
            WHERE id = @ContactId AND org_id = @OrgId AND deleted_at IS NULL
            """;

        internal const string CascadeDelete = """
            DELETE FROM contact_emails          WHERE contact_id = @ContactId AND org_id = @OrgId;
            DELETE FROM contact_phones          WHERE contact_id = @ContactId AND org_id = @OrgId;
            DELETE FROM contact_addresses       WHERE contact_id = @ContactId AND org_id = @OrgId;
            DELETE FROM contact_family_members  WHERE contact_id = @ContactId AND org_id = @OrgId;
            DELETE FROM contact_shared_agents   WHERE contact_id = @ContactId AND org_id = @OrgId;
            DELETE FROM contact_tags            WHERE contact_id = @ContactId;
            DELETE FROM contact_contact_types   WHERE contact_id = @ContactId;
            """;

        // ── Notes ──────────────────────────────────────────────────────────────────
        internal const string GetNotes = """
            SELECT *, COUNT(*) OVER() AS total_count
            FROM contact_notes
            WHERE contact_id = @ContactId AND org_id = @OrgId
            ORDER BY created_at DESC
            LIMIT @Take OFFSET @Skip
            """;

        internal const string AddNote = """
            INSERT INTO contact_notes (id, org_id, contact_id, agent_id, subject, body)
            VALUES (@Id, @OrgId, @ContactId, @AgentId, @Subject, @Body)
            RETURNING *
            """;

        internal const string UpdateNote = """
            UPDATE contact_notes SET subject = @Subject, body = @Body
            WHERE id = @Id AND contact_id = @ContactId AND org_id = @OrgId
            RETURNING *
            """;

        internal const string DeleteNote = """
            DELETE FROM contact_notes
            WHERE id = @Id AND contact_id = @ContactId AND org_id = @OrgId
            """;

        // ── Tags ───────────────────────────────────────────────────────────────────
        internal const string GetContactTags = """
            SELECT td.* FROM tag_definitions td
            JOIN contact_tags ct ON td.id = ct.tag_id
            WHERE ct.contact_id = @Id AND ct.is_active = true
            ORDER BY td.sort_order
            """;

        internal const string AssignTag = """
            INSERT INTO contact_tags (id, org_id, contact_id, tag_id, is_active, assigned_by_agent_id)
            VALUES (gen_random_uuid(), @OrgId, @ContactId, @TagId, true, @AssignedBy)
            ON CONFLICT (contact_id, tag_id) DO UPDATE SET is_active = true, assigned_by_agent_id = @AssignedBy
            """;

        internal const string UnassignTag = """
            UPDATE contact_tags SET is_active = false
            WHERE contact_id = @ContactId AND tag_id = @TagId
            """;

        // ── Contact types ──────────────────────────────────────────────────────────
        internal const string GetContactTypes = """
            SELECT ctd.* FROM contact_type_definitions ctd
            JOIN contact_contact_types cct ON ctd.id = cct.contact_type_id
            WHERE cct.contact_id = @Id
            ORDER BY ctd.sort_order
            """;

        internal const string DeleteContactTypes = """
            DELETE FROM contact_contact_types WHERE contact_id = @ContactId
            """;

        internal const string InsertContactType = """
            INSERT INTO contact_contact_types (contact_id, contact_type_id, org_id)
            VALUES (@ContactId, @TypeId, @OrgId)
            ON CONFLICT DO NOTHING
            """;

        // ── Shared agents ──────────────────────────────────────────────────────────
        internal const string GetSharedAgents = """
            SELECT * FROM contact_shared_agents
            WHERE contact_id = @Id ORDER BY date_assigned DESC
            """;

        internal const string DeleteSharedAgents = """
            DELETE FROM contact_shared_agents WHERE contact_id = @ContactId AND org_id = @OrgId
            """;

        internal const string InsertSharedAgent = """
            INSERT INTO contact_shared_agents (id, org_id, contact_id, agent_id, assignment_type)
            VALUES (gen_random_uuid(), @OrgId, @ContactId, @AgentId, 'secondary-owner')
            ON CONFLICT (contact_id, agent_id) DO NOTHING
            """;

        // ── Family members ─────────────────────────────────────────────────────────
        internal const string GetFamilyMembers = """
            SELECT * FROM contact_family_members WHERE contact_id = @Id ORDER BY created_at
            """;

        internal const string AddFamilyMember = """
            INSERT INTO contact_family_members
              (id, org_id, contact_id, relationship_type_id, first_name, last_name, email, birthday, notes)
            VALUES
              (@Id, @OrgId, @ContactId, @RelationshipTypeId, @FirstName, @LastName, @Email, @Birthday, @Notes)
            RETURNING *
            """;

        internal const string UpdateFamilyMember = """
            UPDATE contact_family_members SET
              relationship_type_id = @RelationshipTypeId,
              first_name = @FirstName,
              last_name  = @LastName,
              email      = @Email,
              birthday   = @Birthday,
              notes      = @Notes
            WHERE id = @Id AND contact_id = @ContactId AND org_id = @OrgId
            RETURNING *
            """;

        internal const string DeleteFamilyMember = """
            DELETE FROM contact_family_members
            WHERE id = @Id AND contact_id = @ContactId AND org_id = @OrgId
            """;

        internal const string ConvertFamilyMember = """
            UPDATE contact_family_members SET converted_contact_id = @ConvertedId
            WHERE id = @Id AND contact_id = @ContactId
            RETURNING *
            """;

        // ── Lookups ────────────────────────────────────────────────────────────────
        internal const string GetTagDefs = """
            SELECT * FROM tag_definitions
            WHERE org_id = @OrgId OR org_id IS NULL
            ORDER BY sort_order
            """;

        internal const string CreateTagDef = """
            INSERT INTO tag_definitions
              (id, org_id, key, name, is_predefined, is_company_tag, is_restricted, is_role_tag, sort_order)
            VALUES
              (@Id, @OrgId, @Key, @Name, @IsPredefined, @IsCompanyTag, @IsRestricted, @IsRoleTag, @SortOrder)
            RETURNING *
            """;

        internal const string DeleteTagDef = """
            DELETE FROM tag_definitions WHERE id = @Id AND org_id = @OrgId
            """;

        internal const string GetTypeDefs = """
            SELECT * FROM contact_type_definitions
            WHERE org_id = @OrgId OR org_id IS NULL
            ORDER BY sort_order
            """;

        internal const string GetRelationshipTypes = """
            SELECT * FROM contact_relationship_types ORDER BY sort_order
            """;

        internal const string GetStatusDefs = """
            SELECT * FROM contact_status_definitions
            WHERE (org_id = @OrgId OR org_id IS NULL) AND is_active = true
            ORDER BY sort_order
            """;

        // ── Bulk ───────────────────────────────────────────────────────────────────
        internal const string BulkUpdateStatus = """
            UPDATE contacts SET status = @Status
            WHERE org_id = @OrgId AND id = ANY(@Ids) AND deleted_at IS NULL
            """;

        // ── People (household sub-records) ─────────────────────────────────────────
        internal const string GetPeople = """
            SELECT * FROM people WHERE contact_id = @ContactId AND deleted_at IS NULL ORDER BY sort_order, created_at
            """;

        internal const string AddPerson = """
            INSERT INTO people
              (contact_id, role, name, email, phone1, phone1_type, phone2, phone2_type,
               company, title, birthday, address, city, state, zip, country,
               social, social_type, sync_id, resource_name, sort_order)
            VALUES
              (@ContactId, @Role, @Name, @Email, @Phone1, @Phone1Type, @Phone2, @Phone2Type,
               @Company, @Title, @Birthday, @Address, @City, @State, @Zip, @Country,
               @Social, @SocialType, @SyncId, @ResourceName, @SortOrder)
            RETURNING *
            """;

        internal const string UpdatePerson = """
            UPDATE people SET
              role        = @Role,
              name        = @Name,
              email       = @Email,
              phone1      = @Phone1,
              phone1_type = @Phone1Type,
              phone2      = @Phone2,
              phone2_type = @Phone2Type,
              company     = @Company,
              title       = @Title,
              birthday    = @Birthday,
              address     = @Address,
              city        = @City,
              state       = @State,
              zip         = @Zip,
              country     = @Country,
              social      = @Social,
              social_type = @SocialType,
              sync_id     = @SyncId,
              resource_name = @ResourceName,
              sort_order  = @SortOrder
            WHERE id = @Id AND contact_id = @ContactId AND deleted_at IS NULL
            RETURNING *
            """;

        internal const string DeletePerson = """
            UPDATE people SET deleted_at = now()
            WHERE id = @PersonId AND contact_id = @ContactId AND deleted_at IS NULL
            """;

        internal const string BulkReassignAgent = """
            UPDATE contacts SET agent_id = @AgentId
            WHERE org_id = @OrgId AND id = ANY(@Ids) AND deleted_at IS NULL
            """;

        internal const string BulkAssignTags = """
            INSERT INTO contact_tags (id, org_id, contact_id, tag_id, is_active)
            SELECT gen_random_uuid(), @OrgId, c.id, t.id, true
            FROM unnest(@ContactIds::uuid[]) c(id)
            CROSS JOIN unnest(@TagIds::uuid[]) t(id)
            ON CONFLICT (contact_id, tag_id) DO UPDATE SET is_active = true
            """;

        // ── Merge ─────────────────────────────────────────────────────────────────
        // activities, contact_notes, deals, tasks use text contact_id;
        // people uses uuid contact_id.
        internal const string MergeReassignTextContactId = """
            UPDATE activities    SET contact_id = @SurvivorId WHERE contact_id = ANY(@DupeIds);
            UPDATE contact_notes SET contact_id = @SurvivorId WHERE contact_id = ANY(@DupeIds);
            UPDATE deals         SET contact_id = @SurvivorId WHERE contact_id = ANY(@DupeIds);
            UPDATE tasks         SET contact_id = @SurvivorId WHERE contact_id = ANY(@DupeIds);
            """;

        internal const string MergeReassignPeople = """
            UPDATE people SET contact_id = @SurvivorId
            WHERE contact_id = ANY(@DupeIds) AND deleted_at IS NULL
            """;

        internal const string MergeSoftDeleteDupes = """
            UPDATE contacts SET deleted_at = now(), deleted_source = 'merge'
            WHERE id = ANY(@DupeIds) AND org_id = @OrgId AND deleted_at IS NULL
            """;

        internal const string MergeLogActivity = """
            INSERT INTO activities
              (agent_id, contact_id, type, status, d, dt, subject, source, org_id)
            VALUES
              (@AgentId, @ContactId, 'merge', 'completed', CURRENT_DATE, now(), @Subject, 'crm', @OrgId)
            """;

        internal const string MergeUpdatePerson = """
            UPDATE people SET
              role        = COALESCE(@Role,       role),
              name        = COALESCE(@Name,       name),
              email       = COALESCE(@Email,      email),
              phone1      = COALESCE(@Phone1,     phone1),
              phone1_type = COALESCE(@Phone1Type, phone1_type),
              phone2      = COALESCE(@Phone2,     phone2),
              phone2_type = COALESCE(@Phone2Type, phone2_type),
              company     = COALESCE(@Company,    company),
              title       = COALESCE(@Title,      title),
              birthday    = COALESCE(@Birthday,   birthday),
              address     = COALESCE(@Address,    address),
              city        = COALESCE(@City,       city),
              state       = COALESCE(@State,      state),
              zip         = COALESCE(@Zip,        zip),
              country     = COALESCE(@Country,    country),
              social      = COALESCE(@Social,     social),
              social_type = COALESCE(@SocialType, social_type),
              website     = COALESCE(@Website,    website),
              updated_at  = now()
            WHERE id = @Id AND contact_id = @SurvivorId
            """;

        // Inserts a new people row for a standalone contact folded into a group during merge.
        // sort_order is appended after the survivor's existing members.
        internal const string MergeInsertPerson = """
            INSERT INTO people
              (id, contact_id, role, name, email,
               phone1, phone1_type, phone2, phone2_type,
               company, title, birthday,
               address, city, state, zip, country,
               social, social_type, website,
               sort_order, created_at, updated_at)
            VALUES
              (gen_random_uuid(), @SurvivorId, @Role, @Name, @Email,
               @Phone1, @Phone1Type, @Phone2, @Phone2Type,
               @Company, @Title, @Birthday,
               @Address, @City, @State, @Zip, @Country,
               @Social, @SocialType, @Website,
               (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM people WHERE contact_id = @SurvivorId),
               now(), now())
            """;

        // ── Recycle Bin ───────────────────────────────────────────────────────────
        internal const string ListTrashContacts = """
            SELECT id, org_id, agent_id, name, first_name, last_name, email, phone1,
                   status, source, deleted_at, deleted_source, created_at, updated_at,
                   NULL::text as kind, NULL::uuid as contact_id,
                   NULL::uuid as parent_id, NULL::text as parent_name
            FROM contacts
            WHERE org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NOT NULL
            ORDER BY deleted_at DESC
            LIMIT @Take OFFSET @Skip;

            SELECT COUNT(*) FROM contacts
            WHERE org_id = @OrgId AND agent_id = @AgentId AND deleted_at IS NOT NULL;

            SELECT p.id, c.org_id, c.agent_id, p.name, NULL as first_name, NULL as last_name,
                   p.email, p.phone1, NULL as status, NULL as source,
                   p.deleted_at, 'crm' as deleted_source, p.created_at, p.updated_at,
                   'person' as kind, p.contact_id,
                   c.id as parent_id, c.name as parent_name
            FROM people p
            JOIN contacts c ON p.contact_id = c.id
            WHERE c.org_id = @OrgId AND c.agent_id = @AgentId
              AND p.deleted_at IS NOT NULL AND c.deleted_at IS NULL
            ORDER BY p.deleted_at DESC
            """;

        internal const string RestoreContact = """
            UPDATE contacts
            SET deleted_at = NULL, deleted_source = NULL, updated_at = now()
            WHERE id = @Id AND org_id = @OrgId AND agent_id = @AgentId
              AND deleted_at IS NOT NULL
            RETURNING *
            """;

        internal const string PermanentDeleteContact = """
            DELETE FROM contacts
            WHERE id = @Id AND org_id = @OrgId AND agent_id = @AgentId
              AND deleted_at IS NOT NULL
            """;
    }

    // ── Core CRUD ──────────────────────────────────────────────────────────────

    public async Task<(IEnumerable<Contact> Items, int Total)> ListAsync(Guid orgId, ContactListFilter filter)
    {
        var orderByCol = filter.OrderBy switch
        {
            "name"         => "name",
            "email"        => "email",
            "status"       => "status",
            "score"        => "score",
            "last_contact" => "last_contact",
            "company"      => "company",
            _              => "created_at"
        };

        using var conn = factory.Create();
        var rows = (await conn.QueryAsync<ContactWithTotal>(
            Sql.BuildList(orderByCol, filter.OrderAscending ? "ASC" : "DESC"),
            new
            {
                OrgId          = orgId,
                filter.SearchTerm,
                filter.Status,
                filter.AgentId,
                Take           = filter.To - filter.From,
                Skip           = filter.From
            })).ToList();

        return (rows.Cast<Contact>(), rows.FirstOrDefault()?.TotalCount ?? 0);
    }

    public async Task<ContactDetail?> GetAsync(Guid orgId, Guid id)
    {
        using var conn  = factory.Create();
        using var multi = await conn.QueryMultipleAsync(Sql.Get, new { Id = id, OrgId = orgId });

        var contact = await multi.ReadSingleOrDefaultAsync<ContactDetail>();
        if (contact is null) return null;

        contact.Emails       = (await multi.ReadAsync<ContactEmail>()).ToList();
        contact.Phones       = (await multi.ReadAsync<ContactPhone>()).ToList();
        contact.Addresses    = (await multi.ReadAsync<ContactAddress>()).ToList();
        contact.Tags         = (await multi.ReadAsync<TagDefinition>()).ToList();
        contact.ContactTypes = (await multi.ReadAsync<ContactTypeDef>()).ToList();
        contact.SharedAgents = (await multi.ReadAsync<ContactSharedAgent>()).ToList();
        contact.People       = (await multi.ReadAsync<ContactPerson>()).ToList();

        return contact;
    }

    public async Task<Contact> CreateAsync(Contact c)
    {
        if (c.Id == Guid.Empty) c.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<Contact>(Sql.Create, c);
    }

    public async Task<Contact?> UpdateAsync(Contact c)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Contact>(Sql.Update, c);
    }

    public async Task<bool> DeleteAsync(Guid orgId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.Delete, new { Id = id, OrgId = orgId }) > 0;
    }

    // ── Emails ─────────────────────────────────────────────────────────────────

    public async Task<IEnumerable<ContactEmail>> GetEmailsAsync(Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactEmail>(Sql.GetEmails, new { Id = contactId });
    }

    public async Task<ContactEmail> AddEmailAsync(ContactEmail e)
    {
        if (e.Id == Guid.Empty) e.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ContactEmail>(Sql.AddEmail, e);
    }

    public async Task<ContactEmail?> UpdateEmailAsync(ContactEmail e)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ContactEmail>(Sql.UpdateEmail, e);
    }

    public async Task<bool> RemoveEmailAsync(Guid orgId, Guid contactId, Guid emailId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.RemoveEmail,
            new { EmailId = emailId, ContactId = contactId, OrgId = orgId }) > 0;
    }

    public async Task<bool> SetEmailPrimaryAsync(Guid orgId, Guid contactId, Guid emailId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.SetEmailPrimary,
            new { EmailId = emailId, ContactId = contactId, OrgId = orgId }) > 0;
    }

    // ── Phones ─────────────────────────────────────────────────────────────────

    public async Task<IEnumerable<ContactPhone>> GetPhonesAsync(Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactPhone>(Sql.GetPhones, new { Id = contactId });
    }

    public async Task<ContactPhone> AddPhoneAsync(ContactPhone p)
    {
        if (p.Id == Guid.Empty) p.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ContactPhone>(Sql.AddPhone, p);
    }

    public async Task<ContactPhone?> UpdatePhoneAsync(ContactPhone p)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ContactPhone>(Sql.UpdatePhone, p);
    }

    public async Task<bool> RemovePhoneAsync(Guid orgId, Guid contactId, Guid phoneId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.RemovePhone,
            new { PhoneId = phoneId, ContactId = contactId, OrgId = orgId }) > 0;
    }

    public async Task<bool> SetPhonePrimaryAsync(Guid orgId, Guid contactId, Guid phoneId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.SetPhonePrimary,
            new { PhoneId = phoneId, ContactId = contactId, OrgId = orgId }) > 0;
    }

    // ── Addresses ──────────────────────────────────────────────────────────────

    public async Task<IEnumerable<ContactAddress>> GetAddressesAsync(Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactAddress>(Sql.GetAddresses, new { Id = contactId });
    }

    public async Task<ContactAddress> AddAddressAsync(ContactAddress a)
    {
        if (a.Id == Guid.Empty) a.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ContactAddress>(Sql.AddAddress, a);
    }

    public async Task<ContactAddress?> UpdateAddressAsync(ContactAddress a)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ContactAddress>(Sql.UpdateAddress, a);
    }

    public async Task<bool> RemoveAddressAsync(Guid orgId, Guid contactId, Guid addressId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.RemoveAddress,
            new { AddressId = addressId, ContactId = contactId, OrgId = orgId }) > 0;
    }

    // ── Notes ──────────────────────────────────────────────────────────────────

    public async Task<(IEnumerable<ContactNote> Items, int Total)> GetNotesAsync(Guid orgId, string contactId, int from, int to)
    {
        using var conn = factory.Create();
        var rows = (await conn.QueryAsync<NoteWithTotal>(Sql.GetNotes,
            new { ContactId = contactId, OrgId = orgId, Take = to - from, Skip = from })).ToList();
        return (rows.Cast<ContactNote>(), rows.FirstOrDefault()?.TotalCount ?? 0);
    }

    public async Task<ContactNote> AddNoteAsync(ContactNote n)
    {
        if (n.Id == Guid.Empty) n.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ContactNote>(Sql.AddNote, n);
    }

    public async Task<ContactNote?> UpdateNoteAsync(ContactNote n)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ContactNote>(Sql.UpdateNote, n);
    }

    public async Task<bool> DeleteNoteAsync(Guid orgId, string contactId, Guid noteId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.DeleteNote,
            new { Id = noteId, ContactId = contactId, OrgId = orgId }) > 0;
    }

    // ── Tags ───────────────────────────────────────────────────────────────────

    public async Task<IEnumerable<TagDefinition>> GetContactTagsAsync(Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<TagDefinition>(Sql.GetContactTags, new { Id = contactId });
    }

    public async Task<bool> AssignTagAsync(Guid orgId, Guid contactId, Guid tagId, Guid? assignedByAgentId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.AssignTag,
            new { OrgId = orgId, ContactId = contactId, TagId = tagId, AssignedBy = assignedByAgentId }) > 0;
    }

    public async Task<bool> UnassignTagAsync(Guid contactId, Guid tagId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.UnassignTag,
            new { ContactId = contactId, TagId = tagId }) > 0;
    }

    // ── Contact types ──────────────────────────────────────────────────────────

    public async Task<IEnumerable<ContactTypeDef>> GetContactTypesAsync(Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactTypeDef>(Sql.GetContactTypes, new { Id = contactId });
    }

    public async Task SetContactTypesAsync(Guid orgId, Guid contactId, IEnumerable<Guid> typeIds, Guid? assignedByAgentId)
    {
        using var conn = factory.Create();
        await conn.ExecuteAsync(Sql.DeleteContactTypes, new { ContactId = contactId });
        foreach (var typeId in typeIds)
            await conn.ExecuteAsync(Sql.InsertContactType,
                new { ContactId = contactId, TypeId = typeId, OrgId = orgId });
    }

    // ── Shared agents ──────────────────────────────────────────────────────────

    public async Task<IEnumerable<ContactSharedAgent>> GetSharedAgentsAsync(Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactSharedAgent>(Sql.GetSharedAgents, new { Id = contactId });
    }

    public async Task SetSharedAgentsAsync(Guid orgId, Guid contactId, IEnumerable<Guid> agentIds)
    {
        using var conn = factory.Create();
        await conn.ExecuteAsync(Sql.DeleteSharedAgents, new { ContactId = contactId, OrgId = orgId });
        foreach (var agentId in agentIds)
            await conn.ExecuteAsync(Sql.InsertSharedAgent,
                new { OrgId = orgId, ContactId = contactId, AgentId = agentId });
    }

    // ── Family members ─────────────────────────────────────────────────────────

    public async Task<IEnumerable<ContactFamilyMember>> GetFamilyMembersAsync(Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactFamilyMember>(Sql.GetFamilyMembers, new { Id = contactId });
    }

    public async Task<ContactFamilyMember> AddFamilyMemberAsync(ContactFamilyMember m)
    {
        if (m.Id == Guid.Empty) m.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ContactFamilyMember>(Sql.AddFamilyMember, m);
    }

    public async Task<ContactFamilyMember?> UpdateFamilyMemberAsync(ContactFamilyMember m)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ContactFamilyMember>(Sql.UpdateFamilyMember, m);
    }

    public async Task<bool> DeleteFamilyMemberAsync(Guid orgId, Guid contactId, Guid memberId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.DeleteFamilyMember,
            new { Id = memberId, ContactId = contactId, OrgId = orgId }) > 0;
    }

    public async Task<ContactFamilyMember?> ConvertFamilyMemberAsync(Guid contactId, Guid memberId, Guid convertedContactId)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ContactFamilyMember>(Sql.ConvertFamilyMember,
            new { Id = memberId, ContactId = contactId, ConvertedId = convertedContactId });
    }

    // ── People (household sub-records) ────────────────────────────────────────

    public async Task<IEnumerable<ContactPerson>> GetPeopleAsync(Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactPerson>(Sql.GetPeople, new { ContactId = contactId });
    }

    public async Task<ContactPerson> AddPersonAsync(ContactPerson p)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<ContactPerson>(Sql.AddPerson, p);
    }

    public async Task<ContactPerson?> UpdatePersonAsync(ContactPerson p)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<ContactPerson>(Sql.UpdatePerson, p);
    }

    public async Task<bool> DeletePersonAsync(Guid contactId, Guid personId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.DeletePerson,
            new { PersonId = personId, ContactId = contactId }) > 0;
    }

    // ── Lookups ────────────────────────────────────────────────────────────────

    public async Task<IEnumerable<TagDefinition>> GetTagDefsAsync(Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<TagDefinition>(Sql.GetTagDefs, new { OrgId = orgId });
    }

    public async Task<TagDefinition> CreateTagDefAsync(TagDefinition t)
    {
        if (t.Id == Guid.Empty) t.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<TagDefinition>(Sql.CreateTagDef, t);
    }

    public async Task<bool> DeleteTagDefAsync(Guid orgId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.DeleteTagDef, new { Id = id, OrgId = orgId }) > 0;
    }

    public async Task<IEnumerable<ContactTypeDef>> GetTypeDefsAsync(Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactTypeDef>(Sql.GetTypeDefs, new { OrgId = orgId });
    }

    public async Task<IEnumerable<ContactRelationshipType>> GetRelationshipTypesAsync()
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactRelationshipType>(Sql.GetRelationshipTypes);
    }

    public async Task<IEnumerable<ContactStatusDef>> GetStatusDefsAsync(Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<ContactStatusDef>(Sql.GetStatusDefs, new { OrgId = orgId });
    }

    public async Task<IEnumerable<string>> GetDistinctSourcesAsync(Guid orgId, Guid agentId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<string>("""
            SELECT DISTINCT source FROM contacts
            WHERE  org_id   = @OrgId
              AND  agent_id = @AgentId
              AND  deleted_at IS NULL
              AND  source IS NOT NULL
              AND  source <> ''
            ORDER BY source
            """, new { OrgId = orgId, AgentId = agentId });
    }

    // ── Bulk ───────────────────────────────────────────────────────────────────

    public async Task<int> BulkUpdateStatusAsync(Guid orgId, IEnumerable<Guid> ids, string status)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.BulkUpdateStatus,
            new { OrgId = orgId, Ids = ids.ToArray(), Status = status });
    }

    public async Task<int> BulkReassignAgentAsync(Guid orgId, IEnumerable<Guid> ids, Guid agentId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.BulkReassignAgent,
            new { OrgId = orgId, Ids = ids.ToArray(), AgentId = agentId });
    }

    public async Task<int> BulkAssignTagsAsync(Guid orgId, IEnumerable<Guid> contactIds, IEnumerable<Guid> tagIds)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.BulkAssignTags,
            new { OrgId = orgId, ContactIds = contactIds.ToArray(), TagIds = tagIds.ToArray() });
    }

    // ── Merge ─────────────────────────────────────────────────────────────────

    public async Task<ContactDetail?> MergeAsync(Guid orgId, Guid agentId, Guid survivorId, Guid[] dupeIds, Contact survivor, PersonMergeItem[]? people = null)
    {
        var survivorIdStr = survivorId.ToString();
        var dupeIdStrs    = dupeIds.Select(d => d.ToString()).ToArray();
        var subject       = $"Merged {dupeIds.Length} duplicate contact{(dupeIds.Length == 1 ? "" : "s")}";

        using var conn = factory.Create();
        conn.Open();
        using var tx = conn.BeginTransaction();
        try
        {
            // Reassign child records (text contact_id columns: activities, notes, deals, tasks)
            await conn.ExecuteAsync(
                Sql.MergeReassignTextContactId,
                new { SurvivorId = survivorIdStr, DupeIds = dupeIdStrs },
                tx);

            // Reassign household sub-persons (uuid contact_id)
            await conn.ExecuteAsync(
                Sql.MergeReassignPeople,
                new { SurvivorId = survivorId, DupeIds = dupeIds },
                tx);

            // Apply the agent's per-member field choices to each people row.
            // Id present  → UPDATE the existing row (group member or reassigned dupe member).
            // Id absent   → INSERT a new row (standalone contact folded into the group).
            if (people is { Length: > 0 })
            {
                foreach (var p in people)
                {
                    if (p.Id is not null)
                    {
                        await conn.ExecuteAsync(
                            Sql.MergeUpdatePerson,
                            new
                            {
                                p.Id, SurvivorId = survivorId,
                                p.Role, p.Name, p.Email,
                                p.Phone1, p.Phone1Type, p.Phone2, p.Phone2Type,
                                p.Company, p.Title, p.Birthday,
                                p.Address, p.City, p.State, p.Zip, p.Country,
                                p.Social, p.SocialType, p.Website
                            },
                            tx);
                    }
                    else
                    {
                        await conn.ExecuteAsync(
                            Sql.MergeInsertPerson,
                            new
                            {
                                SurvivorId = survivorId,
                                p.Role, p.Name, p.Email,
                                p.Phone1, p.Phone1Type, p.Phone2, p.Phone2Type,
                                p.Company, p.Title, p.Birthday,
                                p.Address, p.City, p.State, p.Zip, p.Country,
                                p.Social, p.SocialType, p.Website
                            },
                            tx);
                    }
                }
            }

            // Apply the agent's resolved field choices to the survivor
            await conn.ExecuteAsync(Sql.Update, survivor, tx);

            // Soft-delete the dupes — deleted_source='merge' marks origin; they appear in Recycle Bin and are individually restorable
            await conn.ExecuteAsync(
                Sql.MergeSoftDeleteDupes,
                new { DupeIds = dupeIds, OrgId = orgId },
                tx);

            // Log a merge activity on the survivor for the timeline
            await conn.ExecuteAsync(
                Sql.MergeLogActivity,
                new { AgentId = agentId, ContactId = survivorIdStr, Subject = subject, OrgId = orgId },
                tx);

            tx.Commit();
        }
        catch
        {
            tx.Rollback();
            throw;
        }

        // Re-fetch the survivor via the standard multi-result query (opens its own connection)
        return await GetAsync(orgId, survivorId);
    }

    // ── Agent update + cascade delete ─────────────────────────────────────────

    public async Task<bool> UpdateAgentAsync(Guid orgId, Guid contactId, Guid agentId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.UpdateAgent,
            new { AgentId = agentId, ContactId = contactId, OrgId = orgId }) > 0;
    }

    public async Task CascadeDeleteSubResourcesAsync(Guid orgId, Guid contactId)
    {
        using var conn = factory.Create();
        await conn.ExecuteAsync(Sql.CascadeDelete, new { ContactId = contactId, OrgId = orgId });
    }

    // ── Recycle Bin ────────────────────────────────────────────────────────────

    public async Task<(IEnumerable<TrashItem> Items, int Total)> ListTrashAsync(Guid orgId, Guid agentId, int from, int to)
    {
        var take = Math.Max(1, to - from);
        using var conn  = factory.Create();
        using var multi = await conn.QueryMultipleAsync(
            Sql.ListTrashContacts,
            new { OrgId = orgId, AgentId = agentId, Take = take, Skip = from });

        var contacts = (await multi.ReadAsync<TrashItem>()).ToList();
        var count    = await multi.ReadSingleAsync<int>();
        var people   = (await multi.ReadAsync<TrashItem>()).ToList();

        return ([.. contacts, .. people], count + people.Count);
    }

    public async Task<Contact?> RestoreContactAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Contact>(
            Sql.RestoreContact,
            new { Id = id, OrgId = orgId, AgentId = agentId });
    }

    public async Task<bool> PermanentDeleteContactAsync(Guid orgId, Guid agentId, Guid id)
    {
        using var conn = factory.Create();
        var rows = await conn.ExecuteAsync(
            Sql.PermanentDeleteContact,
            new { Id = id, OrgId = orgId, AgentId = agentId });
        return rows > 0;
    }

    // ── Private helpers ────────────────────────────────────────────────────────
    private class ContactWithTotal : Contact     { public int TotalCount { get; set; } }
    private class NoteWithTotal    : ContactNote { public int TotalCount { get; set; } }
}
