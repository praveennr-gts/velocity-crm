namespace VelocityCRM.Core.Contacts;

public class ContactStatusDef
{
    public Guid Id { get; set; }
    public Guid? OrgId { get; set; }
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    public string? Description { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; }
}
