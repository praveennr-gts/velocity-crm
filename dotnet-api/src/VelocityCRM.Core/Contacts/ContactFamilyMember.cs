namespace VelocityCRM.Core.Contacts;

public class ContactFamilyMember
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public Guid ContactId { get; set; }
    public Guid RelationshipTypeId { get; set; }
    public string? FirstName { get; set; }
    public string? LastName { get; set; }
    public string? Email { get; set; }
    public DateOnly? Birthday { get; set; }
    public string? Notes { get; set; }
    public Guid? ConvertedContactId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
