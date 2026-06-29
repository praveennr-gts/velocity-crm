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
