namespace VelocityCRM.Core.Contacts;

public class ContactRelationshipType
{
    public Guid Id { get; set; }
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    public int SortOrder { get; set; }
}
