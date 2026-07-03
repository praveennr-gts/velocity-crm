namespace VelocityCRM.Core.PublishFlow;

// ── Broker Publish ────────────────────────────────────────────────────────────

public record BrokerPublishStatusDto(
    bool            PublishEnabled,
    bool            PurchaseEnabled,
    bool            LaunchEnabled,
    bool            HasChangedSincePublish,
    DateTimeOffset? LastPublishDate,
    DateTimeOffset? LastLaunchDate);

public record BrokerTrialPeriodDto(
    Guid           Id,
    Guid           OrgId,
    Guid           AppUserId,
    DateTimeOffset TrialStartAt,
    DateTimeOffset TrialEndAt,
    bool           IsPaymentCompleted,
    bool           IsWebsiteVisited,
    DateTimeOffset CreatedAt);

public record SaveBrokerTrialPeriodRequest(
    DateTimeOffset TrialStartAt,
    DateTimeOffset TrialEndAt,
    bool           IsPaymentCompleted = false,
    bool           IsWebsiteVisited   = false);

public record BrokerLaunchInfoDto(
    int AgentCount,
    int MlsCount);

// ── Agent Publish ─────────────────────────────────────────────────────────────

public record AgentPublishStatusDto(
    bool            SaveEnabled,
    bool            PublishEnabled,
    bool            HasChangedSincePublish,
    DateTimeOffset? LastPublishDate);
