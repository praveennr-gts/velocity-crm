namespace VelocityCRM.Core.Leads;

public class LeadRecordAssociation
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public Guid LeadId { get; set; }
    public string RecordId { get; set; } = "";
    public int? RecordType { get; set; }
    public string? Channel { get; set; }
    public string? Message { get; set; }
    public string? Title { get; set; }
    public string? PropertyType { get; set; }
    public string? Address1 { get; set; }
    public string? Address2 { get; set; }
    public string? City { get; set; }
    public string? State { get; set; }
    public string? Zip { get; set; }
    public string? Country { get; set; }
    public string? IdMls { get; set; }
    public decimal? ListingPrice { get; set; }
    public string? Bedrooms { get; set; }
    public string? Bathrooms { get; set; }
    public string? AppointmentType { get; set; }
    public int? EntryType { get; set; }
    public string? ReferrerUrl { get; set; }
    public int? CampaignEmailId { get; set; }
    public DateTime CreatedAt { get; set; }
}
