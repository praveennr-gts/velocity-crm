namespace VelocityCRM.Core.WebsiteStudio;

// ── Broker Homepage Templates ─────────────────────────────────────────────

public record HomepageTemplate
{
    public int      TemplateId         { get; init; }
    public int?     IdCategory         { get; init; }
    public string?  Title              { get; init; }
    public string?  PrimaryColor       { get; init; }
    public string?  SecondaryColor     { get; init; }
    public string?  TertiaryColor      { get; init; }
    public string?  AccentColor        { get; init; }
    public string?  PrimaryFont        { get; init; }
    public string?  SecondaryFont      { get; init; }
    public bool?    UserTheme          { get; init; }
    public bool?    IsCurrentTemplate  { get; init; }
    public string?  PreviewImage       { get; init; }
    public string?  Sections           { get; init; }
    public int?     IdWebsite          { get; init; }
    public bool     IsDeleted          { get; init; }
    public DateTime? DateCreated       { get; init; }
    public DateTime? DateUpdated       { get; init; }
    public DateTime? DateActivated     { get; init; }
}

public record SaveHomepageTemplateRequest
{
    public int?     IdCategory        { get; init; }
    public string?  Title             { get; init; }
    public string?  PrimaryColor      { get; init; }
    public string?  SecondaryColor    { get; init; }
    public string?  TertiaryColor     { get; init; }
    public string?  AccentColor       { get; init; }
    public string?  PrimaryFont       { get; init; }
    public string?  SecondaryFont     { get; init; }
    public bool?    UserTheme         { get; init; }
    public string?  PreviewImage      { get; init; }
    public string?  Sections          { get; init; }
}

// ── Style Management ───────────────────────────────────────────────

public record StyleManagement
{
    public int?     IdWebsite          { get; init; }
    public string?  ColorSet           { get; init; }
    public string?  Fonts              { get; init; }
    public string?  PrimaryColor       { get; init; }
    public string?  SecondaryColor     { get; init; }
    public string?  BackgroundAccent   { get; init; }
    public string?  SectionTitle       { get; init; }
    public string?  HeaderText         { get; init; }
    public string?  HeaderBackground   { get; init; }
}

// ── Fonts ──────────────────────────────────────────────────────────────

public record WebsiteFont
{
    public string? Name { get; init; }
    public string? Url  { get; init; }
    public string? Type { get; init; }
}

// ── SEO Settings ──────────────────────────────────────────────────────────────

// Field names match the legacy frontend key format (HomePagePageMetaTitle, etc.)
// so the FE component can be ported with minimal changes.
public record SeoSettings
{
    public string? HomePagePageMetaTitle            { get; init; }
    public string? HomePagePageMetaDescription      { get; init; }
    public string? SearchResultsPagePageMetaTitle   { get; init; }
    public string? SearchResultsPagePageMetaDescription { get; init; }
    public string? ListingDetailsPagePageMetaTitle  { get; init; }
    public string? ListingDetailsPagePageMetaDescription { get; init; }
    public string? AgentResultsPagePageMetaTitle    { get; init; }
    public string? AgentResultsPagePageMetaDescription { get; init; }
    public string? AgentProfilePagePageMetaTitle    { get; init; }
    public string? AgentProfilePagePageMetaDescription { get; init; }
    public string? OfficeResultsPagePageMetaTitle   { get; init; }
    public string? OfficeResultsPagePageMetaDescription { get; init; }
    public string? OfficeProfilePagePageMetaTitle   { get; init; }
    public string? OfficeProfilePagePageMetaDescription { get; init; }
}

public record SeoSettingsResponse(SeoSettings DefaultSeo, SeoSettings CustomSeo);

// ── Google Settings ───────────────────────────────────────────────────────────────

public record GoogleSettings
{
    public string? GoogleAnalyticsTagId  { get; init; }
    public string? GoogleTagManagerId    { get; init; }
    public string? GoogleMapsAPIKey      { get; init; }
}

// ── Domain + SSL ──────────────────────────────────────────────────────────────

public record DomainSettings
{
    public string? DomainName            { get; init; }
    public bool?   IsOwnDomain           { get; init; }
    public bool?   IsSslEnabled          { get; init; }
    public bool?   IsSslAdded            { get; init; }
    public string? PreLaunchSite         { get; init; }  // from Configuration_Website_Domains.WebsiteUrl
}

public record SetSslCertificateRequest
{
    public bool IsSslAdded   { get; init; }
    public bool IsSslEnabled { get; init; }
}

public record SslTicketStatus
{
    public string?   DomainName     { get; init; }
    public int?      ProcessStatus  { get; init; }
    public int?      RetryStatus    { get; init; }
    public DateTime? DateCreated    { get; init; }
    public DateTime? DateCompleted  { get; init; }
}

// ── Color Collections + Header Styles ────────────────────────────────────────────

public record ColorCollection
{
    public int     IdColorCollection { get; init; }
    public string? Name              { get; init; }
}

public record HeaderStyle
{
    public int     IdHeaderStyle { get; init; }
    public string? Name          { get; init; }
}

public record PresetColor
{
    public int?    IdColorCollection { get; init; }
    public int?    IdHeaderStyle     { get; init; }
    public string? PresetColorsSet   { get; init; }
    public bool?   TopPick           { get; init; }
}

// ── Carousel Slides ───────────────────────────────────────────────────────────────

public record CarouselSlide
{
    public int     IdSlide          { get; init; }
    public string? IdListing        { get; init; }
    public string? Title            { get; init; }
    public string? Type             { get; init; }
    public string? ImageURL         { get; init; }
    public string? ClickThroughLink { get; init; }
    public string? VideoUrl         { get; init; }
    public int?    IdWebsite        { get; init; }
    public string? Active           { get; init; }  // 'Y' | 'N'
    public int?    OrderNo          { get; init; }
    public string? Location         { get; init; }
}

public record SaveSlideRequest
{
    public string? IdListing        { get; init; }
    public string? Title            { get; init; }
    public string? Type             { get; init; }
    public string? ImageURL         { get; init; }
    public string? ClickThroughLink { get; init; }
    public string? VideoUrl         { get; init; }
    public string? Location         { get; init; }
}

public record SlideActivationRequest
{
    public string? Type { get; init; }  // null = apply to all types
}

public record SlideOrderItem
{
    public int IdSlide { get; init; }
    public int OrderNo { get; init; }
}

// ── Carousel Display Options ───────────────────────────────────────────────────────────

public record CarouselDisplayOption
{
    public string? ActiveMedia           { get; init; }
    public string? Listing               { get; init; }
    public string? Neighborhood          { get; init; }
    public string? Custom                { get; init; }
    public bool?   AutoActivate          { get; init; }
    public bool?   AutoUpdateListings    { get; init; }
    public bool?   UseMediaInRandomOrder { get; init; }
}

// ── Carousel Settings (auto-activate + feed) ──────────────────────────────────────────

public record SetHasNewListingsRequest
{
    public bool HasNewListingsBeenAdded { get; init; }
}

public record CarouselSettings
{
    public bool?   AutoActivate            { get; init; }
    public string? FeedListingIds          { get; init; }
    public bool?   HasNewListingsBeenAdded { get; init; }
}

// ── Location Videos ───────────────────────────────────────────────────────────────

public record VideoRegion
{
    public int     IdRegion       { get; init; }
    public string? RegionName     { get; init; }
    public int?    IdAccountGroup { get; init; }
}

public record VideoSlide
{
    public int     IdSlide          { get; init; }
    public string? Title            { get; init; }
    public string? ImageURL         { get; init; }
    public string? VideoURL         { get; init; }
    public string? Region           { get; init; }
    public int?    IdRegion         { get; init; }
    public string? SeoPath          { get; init; }
    public string? ClickThroughLink { get; init; }
}

// ── Navigation (BrokerWebsite_PageManager) ────────────────────────────────────────

public record NavigationPages
{
    public string? CurrentPages             { get; init; }
    public bool?   AreServiceAreaNodesValid { get; init; }
}

public record SaveNavigationRequest
{
    public string? CurrentPages { get; init; }
}

public record SetServiceAreasValidRequest
{
    public bool AreServiceAreaNodesValid { get; init; }
}

// ── Custom Pages (BrokerWebsite_CustomPage) ───────────────────────────────────────

public record CustomPage
{
    public int       Id          { get; init; }
    public string?   Uuid        { get; init; }
    public string?   Title       { get; init; }
    public string?   Text        { get; init; }
    public bool?     Enabled     { get; init; }
    public string?   PreviewUrl  { get; init; }
    public string?   Meta        { get; init; }
    public DateTime? LastUpdated { get; init; }
}

public record SaveCustomPageRequest
{
    public string? Title      { get; init; }
    public string? Text       { get; init; }
    public bool?   Enabled    { get; init; }
    public string? PreviewUrl { get; init; }
}

public record SaveCustomPageMetaRequest
{
    public string? Meta { get; init; }
}

// ── Testimonials (AppUser_Testimonials) ───────────────────────────────────────────

public record Testimonial
{
    public int       Id          { get; init; }
    public int       IdAppuser   { get; init; }
    public string    Name        { get; init; } = "";
    public string    Comment     { get; init; } = "";
    public DateTime? DateCreated { get; init; }
}

public record SaveTestimonialRequest
{
    public string    Name        { get; init; } = "";
    public string    Comment     { get; init; } = "";
    public DateTime? DateCreated { get; init; }
}

// ── Press Items (AppUser_Press) ────────────────────────────────────────────────────

public record PressItem
{
    public int       Id          { get; init; }
    public int       IdAppuser   { get; init; }
    public string    Title       { get; init; } = "";
    public string?   Image       { get; init; }
    public string    Description { get; init; } = "";
    public string?   Source      { get; init; }
    public string    Url         { get; init; } = "";
    public DateTime? DateCreated { get; init; }
}

public record SavePressItemRequest
{
    public string    Title       { get; init; } = "";
    public string?   Image       { get; init; }
    public string    Description { get; init; } = "";
    public string?   Source      { get; init; }
    public string    Url         { get; init; } = "";
    public DateTime? DateCreated { get; init; }
}

// ── Phase 5: Homepage Designer ────────────────────────────────────────────────────

public record BrokerStyleSection(string? StyleSectionJson);

public record BrokerFooterText(string? FooterText);

public record BrokerSetupStatus(bool IsCompleted);

public record BrokerAddress(
    string? Address,
    string? City,
    string? State,
    string? Zipcode);

// ── Phase 6: Broker publish flow ──────────────────────────────────────────────────

public record BrokerPublishStatus(
    bool PublishEnabled,
    bool PurchaseEnabled,
    bool LaunchEnabled,
    DateTime? LastPublishDate,
    DateTime? LastLaunchDate);

public record BrokerTrialPeriod(
    int      Id,
    int      IdWebsite,
    DateTime TrialStartDate,
    DateTime TrialEndDate,
    bool     IsPaymentCompleted,
    bool?    IsBrokerWebsiteVisited);

public record SaveTrialPeriodRequest(
    DateTime TrialStartDate,
    DateTime TrialEndDate,
    bool     IsPaymentCompleted  = false,
    bool     IsBrokerWebsiteVisited = false);

public record BrokerLaunchInfo(
    int AgentCount,
    int MlsCount);

// ── Response envelope (mirrors legacy { Status, Data, Message }) ─────────────────

public record WebsiteStudioEnvelope<T>
{
    public bool    Status  { get; init; }
    public T?      Data    { get; init; }
    public string? Message { get; init; }

    public static WebsiteStudioEnvelope<T> Ok(T data) =>
        new() { Status = true, Data = data };

    public static WebsiteStudioEnvelope<T> Fail(string message) =>
        new() { Status = false, Message = message };
}
