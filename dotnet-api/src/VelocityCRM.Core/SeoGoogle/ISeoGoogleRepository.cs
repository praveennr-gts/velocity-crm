namespace VelocityCRM.Core.SeoGoogle;

public interface ISeoGoogleRepository
{
    Task<BrokerSeoResponse>  GetBrokerSeoAsync(Guid orgId);
    Task                     SaveBrokerSeoAsync(Guid orgId, SaveBrokerSeoRequest req);

    Task<AgentSeoResponse>   GetAgentSeoAsync(Guid appUserId);
    Task                     SaveAgentSeoAsync(Guid appUserId, SaveAgentSeoRequest req);

    Task<GoogleSettingsDto?> GetGoogleSettingsAsync(Guid orgId);
    Task                     SaveGoogleSettingsAsync(Guid orgId, SaveGoogleSettingsRequest req);
}
