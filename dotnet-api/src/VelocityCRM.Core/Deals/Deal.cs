namespace VelocityCRM.Core.Deals;

public class Deal
{
    public Guid      Id        { get; set; }
    public Guid      OrgId     { get; set; }
    public Guid      AgentId   { get; set; }
    public string?   ContactId { get; set; }
    public string    Title     { get; set; } = "";
    public decimal?  Value     { get; set; }
    public string    Stage     { get; set; } = "Prospect";
    public DateOnly? CloseDate { get; set; }
    public string?   Notes     { get; set; }
    public DateTime  CreatedAt { get; set; }
    public DateTime  UpdatedAt { get; set; }
    public DateTime? DeletedAt { get; set; }
}
