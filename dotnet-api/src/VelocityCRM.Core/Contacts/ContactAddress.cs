namespace VelocityCRM.Core.Contacts;

public class ContactAddress
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public Guid ContactId { get; set; }
    public string? Address1 { get; set; }
    public string? Address2 { get; set; }
    public string? City { get; set; }
    public string? State { get; set; }
    public string? Zip { get; set; }
    public string? Country { get; set; }
    public string  Type      { get; set; } = "Home";
    public bool    IsPrimary { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
