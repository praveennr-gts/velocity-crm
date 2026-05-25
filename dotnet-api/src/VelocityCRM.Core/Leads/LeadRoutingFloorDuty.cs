namespace VelocityCRM.Core.Leads;

public class LeadRoutingFloorDuty
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public string[] AgentIds { get; set; } = [];
    public DateTime StartAt { get; set; }
    public DateTime EndAt { get; set; }
    public bool FreezeRouting { get; set; }
    public bool IsApplied { get; set; }
    public string? Description { get; set; }
    public string? Token { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
