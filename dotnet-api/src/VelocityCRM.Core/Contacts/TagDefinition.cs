namespace VelocityCRM.Core.Contacts;

public class TagDefinition
{
    public Guid Id { get; set; }
    public Guid? OrgId { get; set; }
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    public bool IsPredefined { get; set; }
    public bool IsCompanyTag { get; set; }
    public bool IsRestricted { get; set; }
    public bool IsRoleTag { get; set; }
    public bool IsActive { get; set; } = true;
    public int SortOrder { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
