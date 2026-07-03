namespace VelocityCRM.Core.AgentWebsite;

public record AgentWebsiteConfig(
    string?  DefaultPayLoad,
    string?  AgentWebsiteUrl,
    string?  GTSAgentId);

public record AgentActivationStatus(
    bool         IsActive,
    bool         IsTeam,
    DateTimeOffset? DateDeactivated);

public record AgentWebsitePlan(
    bool     IsActive,
    string?  SubscriptionId,
    string?  PlanName);

