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

public record AgentHomepageTemplate(
    int      TemplateId,
    int?     IdCategory,
    string?  Title,
    string?  PrimaryColor,
    string?  SecondaryColor,
    string?  TertiaryColor,
    string?  AccentColor,
    string?  PrimaryFont,
    string?  SecondaryFont,
    bool?    UserTheme,
    bool?    IsCurrentTemplate,
    string?  PreviewImage,
    string?  Sections,
    bool?    IsDeleted,
    DateTime? DateCreated,
    DateTime? DateUpdated,
    DateTime? DateActivated);

public record SaveAgentTemplateRequest(
    int?     IdCategory,
    string?  Title,
    string?  PrimaryColor,
    string?  SecondaryColor,
    string?  TertiaryColor,
    string?  AccentColor,
    string?  PrimaryFont,
    string?  SecondaryFont,
    bool?    UserTheme,
    string?  PreviewImage,
    string?  Sections);

public record AgentPublishStatus(
    bool      SaveEnabled,
    bool      PublishEnabled,
    DateTime? LastPublishDate);
