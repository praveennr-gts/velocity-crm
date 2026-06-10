namespace VelocityCRM.Core.Contacts;

public class ContactNote
{
    public Guid     Id        { get; set; }
    public Guid     OrgId     { get; set; }
    public string   ContactId { get; set; } = "";
    public Guid?    AgentId   { get; set; }
    public string?  Subject   { get; set; }
    public string   Content   { get; set; } = "";   // DB column: content
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
