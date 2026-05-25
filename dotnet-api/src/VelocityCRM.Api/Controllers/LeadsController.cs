using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Api.Requests.Leads;
using VelocityCRM.Api.Responses;
using VelocityCRM.Core.Common;
using VelocityCRM.Core.Leads;

namespace VelocityCRM.Api.Controllers;

/// <summary>Leads — full lifecycle: CRUD, activities, record associations, assignment, referrals, routing, lookups.</summary>
[Route("api/leads")]
public class LeadsController(ILeadService svc, ILeadRepository repo) : ApiControllerBase
{
    // ── Core CRUD ──────────────────────────────────────────────────────────────

    /// <summary>List leads with search, status/type filters, and pagination.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<Lead>), 200)]
    public async Task<IActionResult> List(
        [FromQuery] int from = 0,
        [FromQuery] int to = 50,
        [FromQuery] string? search = null,
        [FromQuery] string? leadStatus = null,
        [FromQuery] string? leadType = null,
        [FromQuery] Guid? agentId = null,
        [FromQuery] string? workflowStatus = null,
        [FromQuery] string orderBy = "received_at",
        [FromQuery] bool asc = false)
    {
        var filter = new LeadListFilter(from, to, search, leadStatus, leadType, agentId, workflowStatus, orderBy, asc);
        var (items, total) = await repo.ListAsync(OrgId, filter);
        return Ok(Paged(items, total, from, to));
    }

    /// <summary>Get full lead detail with recent activities and record associations.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(LeadDetail), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Get(Guid id)
    {
        var lead = await repo.GetAsync(OrgId, id);
        return lead is null ? NotFound() : Ok(lead);
    }

    /// <summary>Create a new lead (inbound inquiry). Returns isDuplicate=true if a matching lead already exists.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(CreateLeadResponse), 201)]
    public async Task<IActionResult> Create([FromBody] CreateLeadRequest req)
    {
        var lead = new Lead
        {
            OrgId           = OrgId,
            AgentId         = req.AgentId ?? AgentId,
            ContactId       = req.ContactId,
            Name            = req.Name,
            Email           = req.Email,
            Phone           = req.Phone,
            Source          = req.Source,
            Message         = req.Message,
            Listing         = req.Listing,
            ReceivedAt      = req.ReceivedAt ?? DateTime.UtcNow,
            Status          = req.WorkflowStatus ?? "new",
            LeadStatusKey   = req.LeadStatusKey,
            LeadTypeKey     = req.LeadTypeKey,
            AssignedAgentId = req.AssignedAgentId,
            LeadFlag        = req.LeadFlag,
            ReferralAmount  = req.ReferralAmount,
            WebsiteId       = req.WebsiteId,
        };
        var (created, isDuplicate) = await svc.CreateAsync(lead);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, new CreateLeadResponse(created, isDuplicate));
    }

    /// <summary>Update lead fields.</summary>
    [HttpPut("{id:guid}")]
    [ProducesResponseType(typeof(Lead), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Update(Guid id, [FromBody] UpdateLeadRequest req)
    {
        var existing = await repo.GetAsync(OrgId, id);
        if (existing is null) return NotFound();

        existing.Name            = req.Name            ?? existing.Name;
        existing.Email           = req.Email           ?? existing.Email;
        existing.Phone           = req.Phone           ?? existing.Phone;
        existing.Source          = req.Source          ?? existing.Source;
        existing.Message         = req.Message         ?? existing.Message;
        existing.Listing         = req.Listing         ?? existing.Listing;
        existing.Status          = req.WorkflowStatus  ?? existing.Status;
        existing.LeadStatusKey   = req.LeadStatusKey   ?? existing.LeadStatusKey;
        existing.LeadTypeKey     = req.LeadTypeKey     ?? existing.LeadTypeKey;
        existing.AssignedAgentId = req.AssignedAgentId ?? existing.AssignedAgentId;
        existing.LeadFlag        = req.LeadFlag        ?? existing.LeadFlag;
        existing.ReferralAmount  = req.ReferralAmount  ?? existing.ReferralAmount;
        existing.WebsiteId       = req.WebsiteId       ?? existing.WebsiteId;

        var updated = await svc.UpdateAsync(existing);
        return updated is null ? NotFound() : Ok(updated);
    }

    /// <summary>Dismiss (soft-delete) a lead.</summary>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Delete(Guid id)
    {
        var deleted = await repo.DeleteAsync(OrgId, id);
        return deleted ? NoContent() : NotFound();
    }

    // ── Assignment ─────────────────────────────────────────────────────────────

    /// <summary>Reassign a lead to a different agent.</summary>
    [HttpPut("{id:guid}/assign")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Assign(Guid id, [FromBody] AssignLeadRequest req)
    {
        var ok = await svc.AssignAgentAsync(OrgId, id, req.AgentId);
        return ok ? NoContent() : NotFound();
    }

    // ── Activities ─────────────────────────────────────────────────────────────

    /// <summary>Paginated activity history for a lead.</summary>
    [HttpGet("{id:guid}/activities")]
    [ProducesResponseType(typeof(PagedResult<LeadActivity>), 200)]
    public async Task<IActionResult> GetActivities(Guid id, [FromQuery] int from = 0, [FromQuery] int to = 50)
    {
        var (items, total) = await repo.GetActivitiesAsync(OrgId, id, from, to);
        return Ok(Paged(items, total, from, to));
    }

    /// <summary>Log an activity against a lead.</summary>
    [HttpPost("{id:guid}/activities")]
    [ProducesResponseType(typeof(LeadActivity), 201)]
    public async Task<IActionResult> AddActivity(Guid id, [FromBody] AddActivityRequest req)
    {
        var activity = new LeadActivity
        {
            OrgId             = OrgId,
            LeadId            = id,
            ContactId         = req.ContactId,
            ActivityTypeCode  = req.ActivityTypeCode,
            AgentId           = AgentId,
            RecordId          = req.RecordId,
            CampaignEmailId   = req.CampaignEmailId,
            Comments          = req.Comments,
            ReplyToActivityId = req.ReplyToActivityId,
        };
        var created = await svc.AddActivityAsync(activity);
        return CreatedAtAction(nameof(GetActivities), new { id }, created);
    }

    // ── Inquiries ──────────────────────────────────────────────────────────────

    [HttpGet("{id:guid}/inquiries")]
    [ProducesResponseType(typeof(IEnumerable<LeadInquiry>), 200)]
    public async Task<IActionResult> GetInquiries(Guid id)
        => Ok(await repo.GetInquiriesAsync(OrgId, id));

    // ── Record associations ────────────────────────────────────────────────────

    [HttpGet("{id:guid}/associations")]
    [ProducesResponseType(typeof(IEnumerable<LeadRecordAssociation>), 200)]
    public async Task<IActionResult> GetAssociations(Guid id)
        => Ok(await repo.GetRecordAssociationsAsync(OrgId, id));

    [HttpPost("{id:guid}/associations")]
    [ProducesResponseType(typeof(LeadRecordAssociation), 201)]
    public async Task<IActionResult> AddAssociation(Guid id, [FromBody] AddAssociationRequest req)
    {
        var assoc = new LeadRecordAssociation
        {
            OrgId           = OrgId,
            LeadId          = id,
            RecordId        = req.RecordId,
            RecordType      = req.RecordType,
            Channel         = req.Channel,
            Message         = req.Message,
            Title           = req.Title,
            PropertyType    = req.PropertyType,
            Address1        = req.Address1,
            City            = req.City,
            State           = req.State,
            Zip             = req.Zip,
            IdMls           = req.IdMls,
            ListingPrice    = req.ListingPrice,
            Bedrooms        = req.Bedrooms,
            Bathrooms       = req.Bathrooms,
            AppointmentType = req.AppointmentType,
        };
        return Ok(await repo.AddRecordAssociationAsync(assoc));
    }

    [HttpDelete("{id:guid}/associations/{assocId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> DeleteAssociation(Guid id, Guid assocId)
    {
        var deleted = await repo.DeleteRecordAssociationAsync(OrgId, id, assocId);
        return deleted ? NoContent() : NotFound();
    }

    // ── Referrals ──────────────────────────────────────────────────────────────

    [HttpGet("{id:guid}/referrals")]
    [ProducesResponseType(typeof(IEnumerable<LeadReferral>), 200)]
    public async Task<IActionResult> GetReferrals(Guid id)
        => Ok(await repo.GetReferralsAsync(OrgId, id));

    [HttpPost("{id:guid}/referrals")]
    [ProducesResponseType(typeof(LeadReferral), 201)]
    public async Task<IActionResult> AddReferral(Guid id, [FromBody] LeadReferral req)
    {
        req.OrgId   = OrgId;
        req.LeadId  = id;
        req.AgentId ??= AgentId;
        return Ok(await repo.AddReferralAsync(req));
    }

    [HttpPut("{id:guid}/referrals/{referralId:guid}")]
    [ProducesResponseType(typeof(LeadReferral), 200)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> UpdateReferral(Guid id, Guid referralId, [FromBody] LeadReferral req)
    {
        req.Id     = referralId;
        req.OrgId  = OrgId;
        req.LeadId = id;
        var updated = await repo.UpdateReferralAsync(req);
        return updated is null ? NotFound() : Ok(updated);
    }

    [HttpDelete("{id:guid}/referrals/{referralId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> DeleteReferral(Guid id, Guid referralId)
    {
        var deleted = await svc.DeleteReferralAsync(OrgId, id, referralId);
        return deleted ? NoContent() : NotFound();
    }

    // ── Routing ────────────────────────────────────────────────────────────────

    [HttpGet("routing/config")]
    [ProducesResponseType(typeof(LeadRoutingConfig), 200)]
    public async Task<IActionResult> GetRoutingConfig()
        => Ok(await repo.GetRoutingConfigAsync(OrgId));

    [HttpPut("routing/config")]
    [ProducesResponseType(typeof(LeadRoutingConfig), 200)]
    public async Task<IActionResult> UpsertRoutingConfig([FromBody] LeadRoutingConfig req)
    {
        req.OrgId = OrgId;
        return Ok(await repo.UpsertRoutingConfigAsync(req));
    }

    [HttpGet("routing/floor-duty")]
    [ProducesResponseType(typeof(IEnumerable<LeadRoutingFloorDuty>), 200)]
    public async Task<IActionResult> GetFloorDuty(
        [FromQuery] DateTime? from = null,
        [FromQuery] DateTime? to = null)
        => Ok(await repo.GetFloorDutyAsync(OrgId, from, to));

    [HttpPost("routing/floor-duty")]
    [ProducesResponseType(typeof(LeadRoutingFloorDuty), 201)]
    public async Task<IActionResult> AddFloorDuty([FromBody] LeadRoutingFloorDuty req)
    {
        req.OrgId = OrgId;
        return Ok(await repo.AddFloorDutyAsync(req));
    }

    [HttpDelete("routing/floor-duty/{dutyId:guid}")]
    [ProducesResponseType(204)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> DeleteFloorDuty(Guid dutyId)
    {
        var deleted = await repo.DeleteFloorDutyAsync(OrgId, dutyId);
        return deleted ? NoContent() : NotFound();
    }

    // ── Lookups ────────────────────────────────────────────────────────────────

    [HttpGet("lookup/statuses")]
    [ProducesResponseType(typeof(IEnumerable<LeadStatusDef>), 200)]
    public async Task<IActionResult> GetStatusDefs()
        => Ok(await repo.GetStatusDefsAsync(OrgId));

    [HttpGet("lookup/types")]
    [ProducesResponseType(typeof(IEnumerable<LeadTypeDef>), 200)]
    public async Task<IActionResult> GetTypeDefs()
        => Ok(await repo.GetTypeDefsAsync(OrgId));

    [HttpGet("lookup/activity-types")]
    [ProducesResponseType(typeof(IEnumerable<LeadActivityTypeDef>), 200)]
    public async Task<IActionResult> GetActivityTypeDefs()
        => Ok(await repo.GetActivityTypeDefsAsync());

    [HttpGet("lookup/referral-statuses")]
    [ProducesResponseType(typeof(IEnumerable<LeadReferralStatus>), 200)]
    public async Task<IActionResult> GetReferralStatuses()
        => Ok(await repo.GetReferralStatusesAsync());
}
