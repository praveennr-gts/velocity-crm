namespace VelocityCRM.Core.Contacts;

public class ContactSharedAgent
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public Guid ContactId { get; set; }
    public Guid AgentId { get; set; }
    public string? AssignmentType { get; set; }
    public DateTime DateAssigned { get; set; }
    public DateTime CreatedAt { get; set; }
}
