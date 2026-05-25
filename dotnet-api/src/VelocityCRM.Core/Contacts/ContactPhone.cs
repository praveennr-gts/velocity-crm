namespace VelocityCRM.Core.Contacts;

public class ContactPhone
{
    public Guid     Id        { get; set; }
    public Guid     OrgId     { get; set; }
    public Guid     ContactId { get; set; }
    public string   Phone     { get; set; } = "";
    public string   Type      { get; set; } = "Mobile";   // DB column: type (Mobile, Home, Work)
    public bool     IsPrimary { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
