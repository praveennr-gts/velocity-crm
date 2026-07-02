namespace VelocityCRM.Core.AgentWebsite;

public record AgentWebsiteConfig(
    string?  DefaultPayLoad,
    string?  AgentWebsiteUrl,
    string?  GTSAgentId);

public record AgentActivationStatus(
    bool      IsActive,
    bool      IsTeam,
    DateTime? DateDeactivated);

public record AgentWebsitePlan(
    bool     IsActive,
    string?  SubscriptionId,
    string?  PlanName);

public record AgentPublishStatus(
    bool      SaveEnabled,
    bool      PublishEnabled,
    DateTime? LastPublishDate);
