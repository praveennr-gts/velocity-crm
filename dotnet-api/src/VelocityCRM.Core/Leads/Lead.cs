namespace VelocityCRM.Core.Leads;

public class Lead
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public Guid? AgentId { get; set; }
    public Guid? ContactId { get; set; }
    public string Name { get; set; } = "";
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public string? Source { get; set; }
    public string? Message { get; set; }
    public string? Listing { get; set; }
    public DateTime ReceivedAt { get; set; }
    public string Status { get; set; } = "new";
    public string? LeadStatusKey { get; set; }
    public string? LeadTypeKey { get; set; }
    public Guid? AssignedAgentId { get; set; }
    public DateTime? DateAssigned { get; set; }
    public DateTime? DateLastActive { get; set; }
    public string? LeadFlag { get; set; }
    public decimal? ReferralAmount { get; set; }
    public string? WebsiteId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? DeletedAt { get; set; }
}

public class LeadDetail : Lead
{
    public List<LeadActivity> RecentActivities { get; set; } = [];
    public List<LeadRecordAssociation> RecordAssociations { get; set; } = [];
    public LeadInquiry? Inquiry { get; set; }
}
