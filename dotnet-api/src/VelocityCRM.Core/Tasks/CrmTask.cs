namespace VelocityCRM.Core.Tasks;

public class CrmTask
{
    public Guid      Id          { get; set; }
    public Guid      OrgId       { get; set; }
    public Guid      AgentId     { get; set; }
    public string?   ContactId   { get; set; }
    public string    Title       { get; set; } = "";
    public string?   Message     { get; set; }
    public DateTime? DueAt       { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime  CreatedAt   { get; set; }
    public DateTime  UpdatedAt   { get; set; }
    public DateTime? DeletedAt   { get; set; }
}
