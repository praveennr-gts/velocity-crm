namespace VelocityCRM.Core.DomainSsl;

public interface IDomainSslRepository
{
    Task<BrokerDomainDto?>    GetBrokerDomainAsync(Guid orgId);
    Task                      SaveBrokerDomainAsync(Guid orgId, SaveBrokerDomainRequest req);

    Task<AgentDomainDto?>     GetAgentDomainAsync(Guid appUserId);
    Task                      SaveAgentDomainAsync(Guid appUserId, SaveAgentDomainRequest req);

    Task<BrokerSslStatusDto?> GetBrokerSslStatusAsync(Guid orgId);
    Task<AgentSslStatusDto?>  GetAgentSslStatusAsync(Guid appUserId);

    Task                      SetBrokerSslCertificateAsync(Guid orgId, bool isSslAdded, bool isSslEnabled);
}
