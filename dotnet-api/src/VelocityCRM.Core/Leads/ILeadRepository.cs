namespace VelocityCRM.Core.Leads;

public interface ILeadRepository
{
    // ── Core CRUD ──────────────────────────────────────────────────────────────
    Task<(IEnumerable<Lead> Items, int Total)> ListAsync(Guid orgId, LeadListFilter filter);
    Task<LeadDetail?> GetAsync(Guid orgId, Guid id);
    Task<Lead> CreateAsync(Lead lead);
    Task<Lead?> UpdateAsync(Lead lead);
    Task<bool> DeleteAsync(Guid orgId, Guid id);

    // ── Activities ─────────────────────────────────────────────────────────────
    Task<(IEnumerable<LeadActivity> Items, int Total)> GetActivitiesAsync(Guid orgId, Guid leadId, int from, int to);
    Task<LeadActivity> AddActivityAsync(LeadActivity activity);

    // ── Inquiries ──────────────────────────────────────────────────────────────
    Task<IEnumerable<LeadInquiry>> GetInquiriesAsync(Guid orgId, Guid leadId);

    // ── Record associations ────────────────────────────────────────────────────
    Task<IEnumerable<LeadRecordAssociation>> GetRecordAssociationsAsync(Guid orgId, Guid leadId);
    Task<LeadRecordAssociation> AddRecordAssociationAsync(LeadRecordAssociation assoc);
    Task<bool> DeleteRecordAssociationAsync(Guid orgId, Guid leadId, Guid assocId);

    // ── Assignment ─────────────────────────────────────────────────────────────
    Task<bool> AssignAgentAsync(Guid orgId, Guid leadId, Guid agentId);

    // ── Referrals ──────────────────────────────────────────────────────────────
    Task<IEnumerable<LeadReferral>> GetReferralsAsync(Guid orgId, Guid leadId);
    Task<LeadReferral> AddReferralAsync(LeadReferral referral);
    Task<LeadReferral?> UpdateReferralAsync(LeadReferral referral);
    Task<bool> DeleteReferralAsync(Guid orgId, Guid leadId, Guid referralId);

    // ── Lookups by contact / email ─────────────────────────────────────────────
    Task<Lead?> FindByContactIdAsync(Guid orgId, Guid contactId);
    Task<Lead?> FindByEmailAndNameAsync(Guid orgId, string email, string name);

    // ── DateLastActive touch ───────────────────────────────────────────────────
    Task TouchDateLastActiveAsync(Guid orgId, Guid leadId);

    // ── Lookups ────────────────────────────────────────────────────────────────
    Task<IEnumerable<LeadStatusDef>> GetStatusDefsAsync(Guid orgId);
    Task<IEnumerable<LeadTypeDef>> GetTypeDefsAsync(Guid orgId);
    Task<IEnumerable<LeadActivityTypeDef>> GetActivityTypeDefsAsync();
    Task<IEnumerable<LeadReferralStatus>> GetReferralStatusesAsync();

    // ── Lead routing ───────────────────────────────────────────────────────────
    Task<LeadRoutingConfig?> GetRoutingConfigAsync(Guid orgId);
    Task<LeadRoutingConfig> UpsertRoutingConfigAsync(LeadRoutingConfig config);
    Task<IEnumerable<LeadRoutingFloorDuty>> GetFloorDutyAsync(Guid orgId, DateTime? from, DateTime? to);
    Task<LeadRoutingFloorDuty> AddFloorDutyAsync(LeadRoutingFloorDuty fd);
    Task<bool> DeleteFloorDutyAsync(Guid orgId, Guid id);
}

public record LeadListFilter(
    int From = 0,
    int To = 50,
    string? SearchTerm = null,
    string? LeadStatusKey = null,
    string? LeadTypeKey = null,
    Guid? AgentId = null,
    string? WorkflowStatus = null,
    string OrderBy = "received_at",
    bool OrderAscending = false
);
