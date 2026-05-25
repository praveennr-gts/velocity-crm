namespace VelocityCRM.Core.Leads;

public class LeadRoutingConfig
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public bool IsActive { get; set; }
    public short RoutingMode { get; set; }
    public string[] AgentIds { get; set; } = [];
    public string[] ProcessingAgentIds { get; set; } = [];
    public string AdditionalLists { get; set; } = "[]";
    public int? IntervalSeconds { get; set; }
    public DateTime ModifiedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
