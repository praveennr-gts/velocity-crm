namespace VelocityCRM.Core.CustomPages;

public record CustomPageDto
{
    public Guid             Id         { get; init; }
    public string?          Title      { get; init; }
    public string?          Content    { get; init; }
    public bool             IsEnabled  { get; init; }
    public string?          PreviewUrl { get; init; }
    public string?          Meta       { get; init; }
    public string?          Slug       { get; init; }
    public DateTimeOffset?  UpdatedAt  { get; init; }
}

public record SaveCustomPageRequest
{
    public string? Title      { get; init; }
    public string? Content    { get; init; }
    public bool    IsEnabled  { get; init; }
    public string? PreviewUrl { get; init; }
}

public record SaveCustomPageMetaRequest(string? Meta);
