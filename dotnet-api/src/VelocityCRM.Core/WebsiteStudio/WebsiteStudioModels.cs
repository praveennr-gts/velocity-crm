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

public record SeoSettings
{
    public string? HomePagePMT              { get; init; }
    public string? HomePagePMD              { get; init; }
    public string? SearchResultsPagePMT     { get; init; }
    public string? SearchResultsPagePMD     { get; init; }
    public string? ListingDetailsPagePMT    { get; init; }
    public string? ListingDetailsPagePMD    { get; init; }
    public string? AgentResultsPagePMT      { get; init; }
    public string? AgentResultsPagePMD      { get; init; }
    public string? AgentProfilePagePMT      { get; init; }
    public string? AgentProfilePagePMD      { get; init; }
    public string? OfficeResultsPagePMT     { get; init; }
    public string? OfficeResultsPagePMD     { get; init; }
    public string? OfficeProfilePagePMT     { get; init; }
    public string? OfficeProfilePagePMD     { get; init; }
}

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
