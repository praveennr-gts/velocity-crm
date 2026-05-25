namespace VelocityCRM.Api.Requests.Leads;

public record CreateLeadRequest(
    string Name,
    string? Email = null, string? Phone = null,
    string? Source = null, string? Message = null, string? Listing = null,
    DateTime? ReceivedAt = null, string? WorkflowStatus = null,
    string? LeadStatusKey = null, string? LeadTypeKey = null,
    Guid? AgentId = null, Guid? ContactId = null, Guid? AssignedAgentId = null,
    string? LeadFlag = null, decimal? ReferralAmount = null, string? WebsiteId = null);

public record UpdateLeadRequest(
    string? Name = null, string? Email = null, string? Phone = null,
    string? Source = null, string? Message = null, string? Listing = null,
    string? WorkflowStatus = null, string? LeadStatusKey = null, string? LeadTypeKey = null,
    Guid? AssignedAgentId = null, string? LeadFlag = null,
    decimal? ReferralAmount = null, string? WebsiteId = null);

public record AssignLeadRequest(Guid AgentId);

public record AddActivityRequest(
    int ActivityTypeCode,
    string? Comments = null, string? RecordId = null,
    Guid? ContactId = null, int? CampaignEmailId = null,
    Guid? ReplyToActivityId = null);

public record AddAssociationRequest(
    string RecordId,
    int? RecordType = null, string? Channel = null,
    string? Message = null, string? Title = null, string? PropertyType = null,
    string? Address1 = null, string? City = null, string? State = null, string? Zip = null,
    string? IdMls = null, decimal? ListingPrice = null,
    string? Bedrooms = null, string? Bathrooms = null, string? AppointmentType = null);
