namespace VelocityCRM.Core.Contacts;

/// <summary>
/// Sub-person record inside a household/company contact (maps to the `people` table).
/// Used when display_as = 'company' and multiple people share one contact row,
/// e.g. spouses or business partners. Distinct from contact_family_members,
/// which stores related-but-separate legacy CRM contacts.
/// </summary>
public class ContactPerson
{
    public Guid    Id        { get; set; }
    public Guid    ContactId { get; set; }

    // Role within the household: Primary | Spouse | Family Member | Friend | Other
    public string? Role { get; set; }

    public string? Name      { get; set; }
    public string? Email     { get; set; }
    public string? Phone1    { get; set; }
    public string? Phone1Type { get; set; }
    public string? Phone2    { get; set; }
    public string? Phone2Type { get; set; }
    public string? Company   { get; set; }
    public string? Title     { get; set; }
    public DateOnly? Birthday { get; set; }

    public string? Address { get; set; }
    public string? City    { get; set; }
    public string? State   { get; set; }
    public string? Zip     { get; set; }
    public string? Country { get; set; }

    public string? Social     { get; set; }
    public string? SocialType { get; set; }

    // Provider sync linkage (Google/Outlook sub-person record)
    public string? SyncId       { get; set; }
    public string? ResourceName { get; set; }

    public int       SortOrder { get; set; }
    public DateTime  CreatedAt { get; set; }
    public DateTime  UpdatedAt { get; set; }
    public DateTime? DeletedAt { get; set; }
}
