using Dapper;
using VelocityCRM.Core.Leads;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Leads;

public class LeadRepository(DbConnectionFactory factory) : ILeadRepository
{
    private static class Sql
    {
        // ── Core CRUD ──────────────────────────────────────────────────────────────
        internal static string BuildList(string orderByCol, string dir) => $"""
            SELECT *, COUNT(*) OVER() AS total_count
            FROM leads
            WHERE org_id = @OrgId
              AND deleted_at IS NULL
              AND (@SearchTerm IS NULL
                   OR name  ILIKE @Like
                   OR email ILIKE @Like
                   OR phone ILIKE @Like)
              AND (@LeadStatusKey  IS NULL OR lead_status_key   = @LeadStatusKey)
              AND (@LeadTypeKey    IS NULL OR lead_type_key     = @LeadTypeKey)
              AND (@AgentId        IS NULL OR assigned_agent_id = @AgentId OR agent_id = @AgentId)
              AND (@WorkflowStatus IS NULL OR status            = @WorkflowStatus)
            ORDER BY {orderByCol} {dir} NULLS LAST
            LIMIT @Take OFFSET @Skip
            """;

        internal const string Get = """
            SELECT * FROM leads WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL;
            SELECT * FROM lead_activities
              WHERE lead_id = @Id AND org_id = @OrgId
              ORDER BY created_at DESC LIMIT 20;
            SELECT * FROM lead_record_associations
              WHERE lead_id = @Id AND org_id = @OrgId ORDER BY created_at DESC;
            SELECT * FROM lead_inquiries
              WHERE lead_id = @Id AND org_id = @OrgId ORDER BY submitted_at DESC LIMIT 1;
            """;

        internal const string Create = """
            INSERT INTO leads
              (id, org_id, agent_id, contact_id, name, email, phone,
               source, message, listing, received_at, status,
               lead_status_key, lead_type_key, assigned_agent_id,
               date_assigned, lead_flag, referral_amount, website_id)
            VALUES
              (@Id, @OrgId, @AgentId, @ContactId, @Name, @Email, @Phone,
               @Source, @Message, @Listing, @ReceivedAt, @Status,
               @LeadStatusKey, @LeadTypeKey, @AssignedAgentId,
               @DateAssigned, @LeadFlag, @ReferralAmount, @WebsiteId)
            RETURNING *
            """;

        internal const string Update = """
            UPDATE leads SET
              name              = @Name,
              email             = @Email,
              phone             = @Phone,
              source            = @Source,
              message           = @Message,
              listing           = @Listing,
              status            = @Status,
              lead_status_key   = @LeadStatusKey,
              lead_type_key     = @LeadTypeKey,
              assigned_agent_id = @AssignedAgentId,
              date_assigned     = @DateAssigned,
              date_last_active  = @DateLastActive,
              lead_flag         = @LeadFlag,
              referral_amount   = @ReferralAmount,
              website_id        = @WebsiteId
            WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL
            RETURNING *
            """;

        internal const string Delete = """
            UPDATE leads SET deleted_at = now(), status = 'dismissed'
            WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL
            """;

        // ── Activities ─────────────────────────────────────────────────────────────
        internal const string GetActivities = """
            SELECT *, COUNT(*) OVER() AS total_count
            FROM lead_activities
            WHERE lead_id = @LeadId AND org_id = @OrgId
            ORDER BY created_at DESC
            LIMIT @Take OFFSET @Skip
            """;

        internal const string AddActivity = """
            INSERT INTO lead_activities
              (id, org_id, lead_id, contact_id, activity_type_code, agent_id,
               record_id, campaign_email_id, comments, reply_to_activity_id)
            VALUES
              (@Id, @OrgId, @LeadId, @ContactId, @ActivityTypeCode, @AgentId,
               @RecordId, @CampaignEmailId, @Comments, @ReplyToActivityId)
            RETURNING *
            """;

        // ── Inquiries ──────────────────────────────────────────────────────────────
        internal const string GetInquiries = """
            SELECT * FROM lead_inquiries
            WHERE lead_id = @LeadId AND org_id = @OrgId ORDER BY submitted_at DESC
            """;

        // ── Record associations ────────────────────────────────────────────────────
        internal const string GetRecordAssociations = """
            SELECT * FROM lead_record_associations
            WHERE lead_id = @LeadId AND org_id = @OrgId ORDER BY created_at DESC
            """;

        internal const string AddRecordAssociation = """
            INSERT INTO lead_record_associations
              (id, org_id, lead_id, record_id, record_type, channel, message, title,
               property_type, address1, address2, city, state, zip, country,
               id_mls, listing_price, bedrooms, bathrooms, appointment_type,
               entry_type, referrer_url, campaign_email_id)
            VALUES
              (@Id, @OrgId, @LeadId, @RecordId, @RecordType, @Channel, @Message, @Title,
               @PropertyType, @Address1, @Address2, @City, @State, @Zip, @Country,
               @IdMls, @ListingPrice, @Bedrooms, @Bathrooms, @AppointmentType,
               @EntryType, @ReferrerUrl, @CampaignEmailId)
            RETURNING *
            """;

        internal const string DeleteRecordAssociation = """
            DELETE FROM lead_record_associations
            WHERE id = @Id AND lead_id = @LeadId AND org_id = @OrgId
            """;

        // ── Assignment ─────────────────────────────────────────────────────────────
        internal const string AssignAgent = """
            UPDATE leads SET assigned_agent_id = @AgentId, date_assigned = now()
            WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL
            """;

        // ── Referrals ──────────────────────────────────────────────────────────────
        internal const string GetReferrals = """
            SELECT * FROM lead_referrals
            WHERE lead_id = @LeadId AND org_id = @OrgId ORDER BY created_at DESC
            """;

        internal const string AddReferral = """
            INSERT INTO lead_referrals
              (id, org_id, lead_id, agent_id, referral_type, referral_source_id, referral_source,
               referring_agent, receiving_broker, broker_contact, broker_phone,
               client_name, client_phone, service, category_id, property_address,
               contract_price, sale_price, agent_fee, referral_due_out, action_commission,
               referral_received, referral_paid_out, paid_to_cartus, paid_to_agent,
               referral_date, follow_up_date, closing_date, check_mailed_date,
               status, referral_status_id, is_registered, notes)
            VALUES
              (@Id, @OrgId, @LeadId, @AgentId, @ReferralType, @ReferralSourceId, @ReferralSource,
               @ReferringAgent, @ReceivingBroker, @BrokerContact, @BrokerPhone,
               @ClientName, @ClientPhone, @Service, @CategoryId, @PropertyAddress,
               @ContractPrice, @SalePrice, @AgentFee, @ReferralDueOut, @ActionCommission,
               @ReferralReceived, @ReferralPaidOut, @PaidToCartus, @PaidToAgent,
               @ReferralDate, @FollowUpDate, @ClosingDate, @CheckMailedDate,
               @Status, @ReferralStatusId, @IsRegistered, @Notes)
            RETURNING *
            """;

        internal const string DeleteReferral = """
            UPDATE lead_referrals SET deleted_at = now()
            WHERE id = @ReferralId AND lead_id = @LeadId AND org_id = @OrgId AND deleted_at IS NULL
            """;

        internal const string FindByContactId = """
            SELECT * FROM leads
            WHERE org_id = @OrgId AND contact_id = @ContactId AND deleted_at IS NULL
            ORDER BY received_at DESC LIMIT 1
            """;

        internal const string FindByEmailAndName = """
            SELECT * FROM leads
            WHERE org_id = @OrgId
              AND lower(email) = lower(@Email)
              AND lower(name)  = lower(@Name)
              AND deleted_at IS NULL
            ORDER BY received_at DESC LIMIT 1
            """;

        internal const string TouchDateLastActive = """
            UPDATE leads SET date_last_active = now()
            WHERE id = @Id AND org_id = @OrgId AND deleted_at IS NULL
            """;

        internal const string UpdateReferral = """
            UPDATE lead_referrals SET
              referral_source_id = @ReferralSourceId, referral_source   = @ReferralSource,
              referring_agent    = @ReferringAgent,   receiving_broker  = @ReceivingBroker,
              broker_contact     = @BrokerContact,    broker_phone      = @BrokerPhone,
              client_name        = @ClientName,       client_phone      = @ClientPhone,
              service            = @Service,          category_id       = @CategoryId,
              property_address   = @PropertyAddress,
              contract_price     = @ContractPrice,    sale_price        = @SalePrice,
              agent_fee          = @AgentFee,         referral_due_out  = @ReferralDueOut,
              action_commission  = @ActionCommission, referral_received  = @ReferralReceived,
              referral_paid_out  = @ReferralPaidOut,  paid_to_cartus    = @PaidToCartus,
              paid_to_agent      = @PaidToAgent,
              referral_date      = @ReferralDate,     follow_up_date    = @FollowUpDate,
              closing_date       = @ClosingDate,      check_mailed_date = @CheckMailedDate,
              status             = @Status,           referral_status_id = @ReferralStatusId,
              is_registered      = @IsRegistered,     notes             = @Notes
            WHERE id = @Id AND org_id = @OrgId
            RETURNING *
            """;

        // ── Lookups ────────────────────────────────────────────────────────────────
        internal const string GetStatusDefs = """
            SELECT * FROM lead_status_definitions
            WHERE (org_id = @OrgId OR org_id IS NULL) AND is_active = true
            ORDER BY sort_order
            """;

        internal const string GetTypeDefs = """
            SELECT * FROM lead_type_definitions
            WHERE (org_id = @OrgId OR org_id IS NULL) AND is_active = true
            ORDER BY sort_order
            """;

        internal const string GetActivityTypeDefs = """
            SELECT * FROM lead_activity_type_definitions WHERE is_active = true ORDER BY sort_order
            """;

        internal const string GetReferralStatuses = """
            SELECT * FROM lead_referral_statuses WHERE is_active = true ORDER BY sort_order
            """;

        // ── Lead routing ───────────────────────────────────────────────────────────
        internal const string GetRoutingConfig = """
            SELECT * FROM lead_routing_config WHERE org_id = @OrgId
            """;

        internal const string UpsertRoutingConfig = """
            INSERT INTO lead_routing_config
              (id, org_id, is_active, routing_mode, agent_ids, processing_agent_ids,
               additional_lists, interval_seconds, modified_at)
            VALUES
              (@Id, @OrgId, @IsActive, @RoutingMode, @AgentIds, @ProcessingAgentIds,
               @AdditionalLists::jsonb, @IntervalSeconds, now())
            ON CONFLICT (org_id) DO UPDATE SET
              is_active            = EXCLUDED.is_active,
              routing_mode         = EXCLUDED.routing_mode,
              agent_ids            = EXCLUDED.agent_ids,
              processing_agent_ids = EXCLUDED.processing_agent_ids,
              additional_lists     = EXCLUDED.additional_lists,
              interval_seconds     = EXCLUDED.interval_seconds,
              modified_at          = now()
            RETURNING *
            """;

        internal const string GetFloorDuty = """
            SELECT * FROM lead_routing_floor_duty
            WHERE org_id = @OrgId
              AND (@From IS NULL OR end_at   >= @From)
              AND (@To   IS NULL OR start_at <= @To)
            ORDER BY start_at
            """;

        internal const string AddFloorDuty = """
            INSERT INTO lead_routing_floor_duty
              (id, org_id, agent_ids, start_at, end_at, freeze_routing, is_applied, description, token)
            VALUES
              (@Id, @OrgId, @AgentIds, @StartAt, @EndAt, @FreezeRouting, @IsApplied, @Description, @Token)
            RETURNING *
            """;

        internal const string DeleteFloorDuty = """
            DELETE FROM lead_routing_floor_duty WHERE id = @Id AND org_id = @OrgId
            """;
    }

    // ── Core CRUD ──────────────────────────────────────────────────────────────

    public async Task<(IEnumerable<Lead> Items, int Total)> ListAsync(Guid orgId, LeadListFilter filter)
    {
        var orderByCol = filter.OrderBy switch
        {
            "name"        => "name",
            "status"      => "lead_status_key",
            "type"        => "lead_type_key",
            "assigned"    => "date_assigned",
            "last_active" => "date_last_active",
            _             => "received_at"
        };

        using var conn = factory.Create();
        var rows = (await conn.QueryAsync<LeadWithTotal>(
            Sql.BuildList(orderByCol, filter.OrderAscending ? "ASC" : "DESC"),
            new
            {
                OrgId           = orgId,
                filter.SearchTerm,
                Like            = filter.SearchTerm is null ? null : $"%{filter.SearchTerm}%",
                filter.LeadStatusKey,
                filter.LeadTypeKey,
                filter.AgentId,
                filter.WorkflowStatus,
                Take            = filter.To - filter.From,
                Skip            = filter.From
            })).ToList();

        return (rows.Cast<Lead>(), rows.FirstOrDefault()?.TotalCount ?? 0);
    }

    public async Task<LeadDetail?> GetAsync(Guid orgId, Guid id)
    {
        using var conn  = factory.Create();
        using var multi = await conn.QueryMultipleAsync(Sql.Get, new { Id = id, OrgId = orgId });

        var lead = await multi.ReadSingleOrDefaultAsync<LeadDetail>();
        if (lead is null) return null;

        lead.RecentActivities   = (await multi.ReadAsync<LeadActivity>()).ToList();
        lead.RecordAssociations = (await multi.ReadAsync<LeadRecordAssociation>()).ToList();
        lead.Inquiry            = (await multi.ReadAsync<LeadInquiry>()).FirstOrDefault();

        return lead;
    }

    public async Task<Lead> CreateAsync(Lead l)
    {
        if (l.Id == Guid.Empty) l.Id = Guid.NewGuid();
        if (l.ReceivedAt == default) l.ReceivedAt = DateTime.UtcNow;
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<Lead>(Sql.Create, l);
    }

    public async Task<Lead?> UpdateAsync(Lead l)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Lead>(Sql.Update, l);
    }

    public async Task<bool> DeleteAsync(Guid orgId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.Delete, new { Id = id, OrgId = orgId }) > 0;
    }

    // ── Activities ─────────────────────────────────────────────────────────────

    public async Task<(IEnumerable<LeadActivity> Items, int Total)> GetActivitiesAsync(Guid orgId, Guid leadId, int from, int to)
    {
        using var conn = factory.Create();
        var rows = (await conn.QueryAsync<ActivityWithTotal>(Sql.GetActivities,
            new { LeadId = leadId, OrgId = orgId, Take = to - from, Skip = from })).ToList();
        return (rows.Cast<LeadActivity>(), rows.FirstOrDefault()?.TotalCount ?? 0);
    }

    public async Task<LeadActivity> AddActivityAsync(LeadActivity a)
    {
        if (a.Id == Guid.Empty) a.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<LeadActivity>(Sql.AddActivity, a);
    }

    // ── Inquiries ──────────────────────────────────────────────────────────────

    public async Task<IEnumerable<LeadInquiry>> GetInquiriesAsync(Guid orgId, Guid leadId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<LeadInquiry>(Sql.GetInquiries,
            new { LeadId = leadId, OrgId = orgId });
    }

    // ── Record associations ────────────────────────────────────────────────────

    public async Task<IEnumerable<LeadRecordAssociation>> GetRecordAssociationsAsync(Guid orgId, Guid leadId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<LeadRecordAssociation>(Sql.GetRecordAssociations,
            new { LeadId = leadId, OrgId = orgId });
    }

    public async Task<LeadRecordAssociation> AddRecordAssociationAsync(LeadRecordAssociation a)
    {
        if (a.Id == Guid.Empty) a.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<LeadRecordAssociation>(Sql.AddRecordAssociation, a);
    }

    public async Task<bool> DeleteRecordAssociationAsync(Guid orgId, Guid leadId, Guid assocId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.DeleteRecordAssociation,
            new { Id = assocId, LeadId = leadId, OrgId = orgId }) > 0;
    }

    // ── Assignment ─────────────────────────────────────────────────────────────

    public async Task<bool> AssignAgentAsync(Guid orgId, Guid leadId, Guid agentId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.AssignAgent,
            new { Id = leadId, OrgId = orgId, AgentId = agentId }) > 0;
    }

    // ── Referrals ──────────────────────────────────────────────────────────────

    public async Task<IEnumerable<LeadReferral>> GetReferralsAsync(Guid orgId, Guid leadId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<LeadReferral>(Sql.GetReferrals,
            new { LeadId = leadId, OrgId = orgId });
    }

    public async Task<LeadReferral> AddReferralAsync(LeadReferral r)
    {
        if (r.Id == Guid.Empty) r.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<LeadReferral>(Sql.AddReferral, r);
    }

    public async Task<LeadReferral?> UpdateReferralAsync(LeadReferral r)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<LeadReferral>(Sql.UpdateReferral, r);
    }

    public async Task<bool> DeleteReferralAsync(Guid orgId, Guid leadId, Guid referralId)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.DeleteReferral,
            new { ReferralId = referralId, LeadId = leadId, OrgId = orgId }) > 0;
    }

    public async Task<Lead?> FindByContactIdAsync(Guid orgId, Guid contactId)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Lead>(Sql.FindByContactId,
            new { OrgId = orgId, ContactId = contactId });
    }

    public async Task<Lead?> FindByEmailAndNameAsync(Guid orgId, string email, string name)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Lead>(Sql.FindByEmailAndName,
            new { OrgId = orgId, Email = email, Name = name });
    }

    public async Task TouchDateLastActiveAsync(Guid orgId, Guid leadId)
    {
        using var conn = factory.Create();
        await conn.ExecuteAsync(Sql.TouchDateLastActive, new { Id = leadId, OrgId = orgId });
    }

    // ── Lookups ────────────────────────────────────────────────────────────────

    public async Task<IEnumerable<LeadStatusDef>> GetStatusDefsAsync(Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<LeadStatusDef>(Sql.GetStatusDefs, new { OrgId = orgId });
    }

    public async Task<IEnumerable<LeadTypeDef>> GetTypeDefsAsync(Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<LeadTypeDef>(Sql.GetTypeDefs, new { OrgId = orgId });
    }

    public async Task<IEnumerable<LeadActivityTypeDef>> GetActivityTypeDefsAsync()
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<LeadActivityTypeDef>(Sql.GetActivityTypeDefs);
    }

    public async Task<IEnumerable<LeadReferralStatus>> GetReferralStatusesAsync()
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<LeadReferralStatus>(Sql.GetReferralStatuses);
    }

    // ── Lead routing ───────────────────────────────────────────────────────────

    public async Task<LeadRoutingConfig?> GetRoutingConfigAsync(Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<LeadRoutingConfig>(Sql.GetRoutingConfig,
            new { OrgId = orgId });
    }

    public async Task<LeadRoutingConfig> UpsertRoutingConfigAsync(LeadRoutingConfig c)
    {
        if (c.Id == Guid.Empty) c.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<LeadRoutingConfig>(Sql.UpsertRoutingConfig, c);
    }

    public async Task<IEnumerable<LeadRoutingFloorDuty>> GetFloorDutyAsync(Guid orgId, DateTime? from, DateTime? to)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<LeadRoutingFloorDuty>(Sql.GetFloorDuty,
            new { OrgId = orgId, From = from, To = to });
    }

    public async Task<LeadRoutingFloorDuty> AddFloorDutyAsync(LeadRoutingFloorDuty fd)
    {
        if (fd.Id == Guid.Empty) fd.Id = Guid.NewGuid();
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<LeadRoutingFloorDuty>(Sql.AddFloorDuty, fd);
    }

    public async Task<bool> DeleteFloorDutyAsync(Guid orgId, Guid id)
    {
        using var conn = factory.Create();
        return await conn.ExecuteAsync(Sql.DeleteFloorDuty, new { Id = id, OrgId = orgId }) > 0;
    }

    // ── Private helpers ────────────────────────────────────────────────────────
    private class LeadWithTotal     : Lead         { public int TotalCount { get; set; } }
    private class ActivityWithTotal : LeadActivity { public int TotalCount { get; set; } }
}
