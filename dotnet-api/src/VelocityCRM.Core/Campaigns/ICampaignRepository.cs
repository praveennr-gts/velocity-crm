namespace VelocityCRM.Core.Campaigns;

public interface ICampaignRepository
{
    Task<IEnumerable<ContactCampaign>> GetByContactEmailAsync(string email);
}
