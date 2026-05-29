namespace VelocityCRM.Core.Activities;

public class Activity
{
    public Guid      Id              { get; set; }
    public Guid      OrgId           { get; set; }
    public Guid      AgentId         { get; set; }
    public Guid?     ContactId       { get; set; }
    public Guid?     PersonId        { get; set; }
    public string    Type            { get; set; } = "";
    public string?   Subtype         { get; set; }
    public string    Status          { get; set; } = "planned";
    public DateOnly  D               { get; set; }
    public DateTime? Dt              { get; set; }
    public int?      DurationMinutes { get; set; }
    public string?   Subject         { get; set; }
    public string?   Message         { get; set; }
    public string?   Location        { get; set; }
    public string    Source          { get; set; } = "crm";
    public string?   Direction       { get; set; }
    public string?   ExternalId      { get; set; }
    public string?   ExternalEtag    { get; set; }
    public DateTime  CreatedAt       { get; set; }
    public DateTime  UpdatedAt       { get; set; }
    public DateTime? DeletedAt       { get; set; }
}
