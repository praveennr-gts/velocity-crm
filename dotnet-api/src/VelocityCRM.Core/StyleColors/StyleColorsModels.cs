namespace VelocityCRM.Core.StyleColors;

public record StyleSettingsDto
{
    public string? ColorSet          { get; init; }
    public string? PrimaryColor      { get; init; }
    public string? SecondaryColor    { get; init; }
    public string? BackgroundAccent  { get; init; }
    public string? SectionTitle      { get; init; }
    public string? HeaderText        { get; init; }
    public string? HeaderBackground  { get; init; }
    public string? Fonts             { get; init; }
}

public record SaveStyleSettingsRequest(
    string? ColorSet,
    string? Fonts,
    string? PrimaryColor,
    string? SecondaryColor,
    string? BackgroundAccent,
    string? SectionTitle,
    string? HeaderText,
    string? HeaderBackground);

public record StyleFontDto(string? Name, string? Url, string? FontType);

public record ColorCollectionDto(Guid Id, string? Name);

public record HeaderStyleDto(Guid Id, string? Name);

public record PresetColorDto
{
    public Guid    ColorCollectionId { get; init; }
    public Guid    HeaderStyleId     { get; init; }
    public string? ColorSet          { get; init; }
    public bool    IsTopPick         { get; init; }
}

public record StyleSectionDto(string? StyleSectionJson);

public record SaveStyleSectionRequest(string? StyleSectionJson);

public record FooterTextDto(string? FooterText);

public record SaveFooterTextRequest(string? FooterText);
