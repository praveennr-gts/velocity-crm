namespace VelocityCRM.Core.Campaigns;

public class ContactCampaign
{
    public string   Id            { get; set; } = "";
    public int      DripEmailId   { get; set; }
    public string   Name          { get; set; } = "";
    public int      DripStatus    { get; set; }
    public int      ContactStatus { get; set; }
    public DateTime EnrolledAt    { get; set; }
    public int      EmailsSent    { get; set; }
    public int      Opens         { get; set; }
    public int      Clicks        { get; set; }
}
