namespace VelocityCRM.Core.Leads;

public class LeadActivity
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public Guid LeadId { get; set; }
    public Guid? ContactId { get; set; }
    public int ActivityTypeCode { get; set; }
    public Guid? AgentId { get; set; }
    public string? RecordId { get; set; }
    public int? CampaignEmailId { get; set; }
    public string? Comments { get; set; }
    public Guid? ReplyToActivityId { get; set; }
    public DateTime CreatedAt { get; set; }
}
