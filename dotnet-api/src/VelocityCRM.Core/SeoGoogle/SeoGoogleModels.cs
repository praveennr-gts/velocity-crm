namespace VelocityCRM.Core.SeoGoogle;

public record BrokerSeoDto
{
    public string? HomePageTitle              { get; init; }
    public string? HomePageDescription        { get; init; }
    public string? SearchResultsTitle         { get; init; }
    public string? SearchResultsDescription   { get; init; }
    public string? ListingDetailsTitle        { get; init; }
    public string? ListingDetailsDescription  { get; init; }
    public string? AgentResultsTitle          { get; init; }
    public string? AgentResultsDescription    { get; init; }
    public string? AgentProfileTitle          { get; init; }
    public string? AgentProfileDescription    { get; init; }
    public string? OfficeResultsTitle         { get; init; }
    public string? OfficeResultsDescription   { get; init; }
    public string? OfficeProfileTitle         { get; init; }
    public string? OfficeProfileDescription   { get; init; }
}

public record BrokerSeoResponse(BrokerSeoDto DefaultSeo, BrokerSeoDto CustomSeo);

public record SaveBrokerSeoRequest
{
    public string? HomePageTitle              { get; init; }
    public string? HomePageDescription        { get; init; }
    public string? SearchResultsTitle         { get; init; }
    public string? SearchResultsDescription   { get; init; }
    public string? ListingDetailsTitle        { get; init; }
    public string? ListingDetailsDescription  { get; init; }
    public string? AgentResultsTitle          { get; init; }
    public string? AgentResultsDescription    { get; init; }
    public string? AgentProfileTitle          { get; init; }
    public string? AgentProfileDescription    { get; init; }
    public string? OfficeResultsTitle         { get; init; }
    public string? OfficeResultsDescription   { get; init; }
    public string? OfficeProfileTitle         { get; init; }
    public string? OfficeProfileDescription   { get; init; }
}

public record AgentSeoDto
{
    public string? HomePageTitle             { get; init; }
    public string? HomePageDescription       { get; init; }
    public string? SearchResultsTitle        { get; init; }
    public string? SearchResultsDescription  { get; init; }
    public string? ListingDetailsTitle       { get; init; }
    public string? ListingDetailsDescription { get; init; }
    public string? AgentProfileTitle         { get; init; }
    public string? AgentProfileDescription   { get; init; }
}

public record AgentSeoResponse(AgentSeoDto DefaultSeo, AgentSeoDto CustomSeo);

public record SaveAgentSeoRequest
{
    public string? HomePageTitle             { get; init; }
    public string? HomePageDescription       { get; init; }
    public string? SearchResultsTitle        { get; init; }
    public string? SearchResultsDescription  { get; init; }
    public string? ListingDetailsTitle       { get; init; }
    public string? ListingDetailsDescription { get; init; }
    public string? AgentProfileTitle         { get; init; }
    public string? AgentProfileDescription   { get; init; }
}

public record GoogleSettingsDto(string? AnalyticsTagId, string? TagManagerId, string? MapsApiKey);

public record SaveGoogleSettingsRequest(string? AnalyticsTagId, string? TagManagerId, string? MapsApiKey);
