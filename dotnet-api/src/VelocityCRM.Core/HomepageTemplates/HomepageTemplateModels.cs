namespace VelocityCRM.Core.HomepageTemplates;

public record HomepageTemplateDto
{
    public Guid            Id             { get; init; }
    public string          WebsiteType    { get; init; } = "";
    public Guid?           OrgId          { get; init; }
    public Guid?           AppUserId      { get; init; }
    public string          Title          { get; init; } = "";
    public Guid?           CategoryId     { get; init; }
    public string?         PrimaryColor   { get; init; }
    public string?         SecondaryColor { get; init; }
    public string?         TertiaryColor  { get; init; }
    public string?         AccentColor    { get; init; }
    public string?         PrimaryFont    { get; init; }
    public string?         SecondaryFont  { get; init; }
    public string?         Sections       { get; init; }
    public string?         PreviewImage   { get; init; }
    public bool            IsUserTheme    { get; init; }
    public bool            IsActive       { get; init; }
    public bool            IsDeleted      { get; init; }
    public DateTimeOffset  CreatedAt      { get; init; }
    public DateTimeOffset  UpdatedAt      { get; init; }
    public DateTimeOffset? ActivatedAt    { get; init; }
}

public record SaveHomepageTemplateRequest(
    string?  Title,
    Guid?    CategoryId,
    string?  PrimaryColor,
    string?  SecondaryColor,
    string?  TertiaryColor,
    string?  AccentColor,
    string?  PrimaryFont,
    string?  SecondaryFont,
    bool?    IsUserTheme,
    string?  PreviewImage,
    string?  Sections);
