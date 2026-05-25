namespace VelocityCRM.Core.Contacts;

public class ContactEmail
{
    public Guid     Id        { get; set; }
    public Guid     OrgId     { get; set; }
    public Guid     ContactId { get; set; }
    public string   Email     { get; set; } = "";
    public string   Type      { get; set; } = "Primary";   // DB column: type (Primary, Secondary, Work, Other)
    public bool     IsPrimary { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
