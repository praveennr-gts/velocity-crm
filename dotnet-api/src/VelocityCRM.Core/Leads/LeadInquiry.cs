namespace VelocityCRM.Core.Leads;

public class LeadInquiry
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public Guid LeadId { get; set; }
    public string? Email { get; set; }
    public string? Title { get; set; }
    public string? Comments { get; set; }
    public DateTime SubmittedAt { get; set; }
}
