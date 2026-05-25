namespace VelocityCRM.Core.Leads;

public class LeadActivityTypeDef
{
    public Guid Id { get; set; }
    public int Code { get; set; }
    public string Name { get; set; } = "";
    public string? Description { get; set; }
    public bool IsLogType { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}
