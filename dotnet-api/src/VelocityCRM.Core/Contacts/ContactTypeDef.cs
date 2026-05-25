namespace VelocityCRM.Core.Contacts;

public class ContactTypeDef
{
    public Guid Id { get; set; }
    public Guid? OrgId { get; set; }
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; }
}
