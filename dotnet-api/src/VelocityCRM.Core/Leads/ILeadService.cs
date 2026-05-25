namespace VelocityCRM.Core.Leads;

public interface ILeadService
{
    // Update lead + auto-log activities on every save + status-change events
    Task<Lead?> UpdateAsync(Lead lead);

    // Add activity + always touch DateLastActive
    Task<LeadActivity> AddActivityAsync(LeadActivity activity);

    // Assign agent + update contact.agent_id + log assignment activity
    Task<bool> AssignAgentAsync(Guid orgId, Guid leadId, Guid agentId);

    // Create lead with duplicate check
    Task<(Lead Lead, bool IsDuplicate)> CreateAsync(Lead lead);

    // Soft-delete referral
    Task<bool> DeleteReferralAsync(Guid orgId, Guid leadId, Guid referralId);
}
