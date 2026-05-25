using VelocityCRM.Core.Contacts;

namespace VelocityCRM.Core.Leads;

public class LeadService(ILeadRepository leads, IContactRepository contacts) : ILeadService
{
    // ── Update + activity logging ──────────────────────────────────────────────

    public async Task<Lead?> UpdateAsync(Lead lead)
    {
        var current = await leads.GetAsync(lead.OrgId, lead.Id);
        if (current is null) return null;

        lead.DateLastActive = DateTime.UtcNow;
        var updated = await leads.UpdateAsync(lead);
        if (updated is null) return null;

        await leads.AddActivityAsync(new LeadActivity
        {
            OrgId            = lead.OrgId,
            LeadId           = lead.Id,
            ContactId        = lead.ContactId,
            AgentId          = lead.AgentId,
            ActivityTypeCode = 1010   // LeadUpdated
        });

        if (current.LeadStatusKey != lead.LeadStatusKey && lead.LeadStatusKey is not null)
        {
            await leads.AddActivityAsync(new LeadActivity
            {
                OrgId            = lead.OrgId,
                LeadId           = lead.Id,
                ContactId        = lead.ContactId,
                AgentId          = lead.AgentId,
                ActivityTypeCode = 40,   // StatusChanged
                Comments         = $"Status changed to {lead.LeadStatusKey}"
            });
        }

        await leads.TouchDateLastActiveAsync(lead.OrgId, lead.Id);
        return updated;
    }

    // ── Add activity + touch DateLastActive ────────────────────────────────────

    public async Task<LeadActivity> AddActivityAsync(LeadActivity activity)
    {
        var saved = await leads.AddActivityAsync(activity);
        await leads.TouchDateLastActiveAsync(activity.OrgId, activity.LeadId);
        return saved;
    }

    // ── Assign agent ───────────────────────────────────────────────────────────

    public async Task<bool> AssignAgentAsync(Guid orgId, Guid leadId, Guid agentId)
    {
        var lead = await leads.GetAsync(orgId, leadId);
        if (lead is null) return false;

        var ok = await leads.AssignAgentAsync(orgId, leadId, agentId);
        if (!ok) return false;

        // Keep contact.agent_id in sync
        if (lead.ContactId.HasValue)
            await contacts.UpdateAgentAsync(orgId, lead.ContactId.Value, agentId);

        await leads.AddActivityAsync(new LeadActivity
        {
            OrgId            = orgId,
            LeadId           = leadId,
            ContactId        = lead.ContactId,
            AgentId          = agentId,
            ActivityTypeCode = 1,   // LeadAssigned
            Comments         = $"Assigned to agent {agentId}"
        });
        await leads.TouchDateLastActiveAsync(orgId, leadId);
        return true;
    }

    // ── Create with dedup ──────────────────────────────────────────────────────

    public async Task<(Lead Lead, bool IsDuplicate)> CreateAsync(Lead lead)
    {
        if (!string.IsNullOrWhiteSpace(lead.Email))
        {
            var dup = await leads.FindByEmailAndNameAsync(lead.OrgId, lead.Email, lead.Name);
            if (dup is not null) return (dup, true);
        }

        var created = await leads.CreateAsync(lead);

        await leads.AddActivityAsync(new LeadActivity
        {
            OrgId            = lead.OrgId,
            LeadId           = created.Id,
            ContactId        = created.ContactId,
            AgentId          = created.AgentId,
            ActivityTypeCode = 1000   // LeadCreated
        });
        await leads.TouchDateLastActiveAsync(lead.OrgId, created.Id);
        return (created, false);
    }

    // ── Soft-delete referral ───────────────────────────────────────────────────

    public Task<bool> DeleteReferralAsync(Guid orgId, Guid leadId, Guid referralId)
        => leads.DeleteReferralAsync(orgId, leadId, referralId);
}
