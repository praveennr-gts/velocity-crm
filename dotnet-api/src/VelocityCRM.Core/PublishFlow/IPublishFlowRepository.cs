namespace VelocityCRM.Core.PublishFlow;

public interface IPublishFlowRepository
{
    // Broker publish flow
    Task<BrokerPublishStatusDto> GetBrokerPublishStatusAsync(Guid orgId);
    Task                         RecordBrokerPublishAsync(Guid orgId);
    Task                         RecordBrokerLaunchAsync(Guid orgId);
    Task<BrokerLaunchInfoDto>    GetBrokerLaunchInfoAsync(Guid orgId);
    Task<BrokerTrialPeriodDto?>  GetBrokerTrialPeriodAsync(Guid orgId);
    Task                         SaveBrokerTrialPeriodAsync(Guid orgId, Guid appUserId, SaveBrokerTrialPeriodRequest req);

    // Agent publish flow
    Task<AgentPublishStatusDto> GetAgentPublishStatusAsync(Guid appUserId);
    Task                        RecordAgentPublishAsync(Guid appUserId, Guid orgId, string? agentExternalId);
}
