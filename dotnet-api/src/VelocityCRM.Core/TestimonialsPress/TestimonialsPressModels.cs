namespace VelocityCRM.Core.TestimonialsPress;

public record TestimonialDto
{
    public Guid            Id        { get; init; }
    public string          Name      { get; init; } = "";
    public string          Comment   { get; init; } = "";
    public DateTimeOffset? CreatedAt { get; init; }
    public DateTimeOffset? UpdatedAt { get; init; }
}

public record SaveTestimonialRequest
{
    public string Name    { get; init; } = "";
    public string Comment { get; init; } = "";
}

public record PressItemDto
{
    public Guid            Id          { get; init; }
    public string          Title       { get; init; } = "";
    public string?         ImageUrl    { get; init; }
    public string          Description { get; init; } = "";
    public string?         Source      { get; init; }
    public string?         Url         { get; init; }
    public DateTimeOffset? CreatedAt   { get; init; }
    public DateTimeOffset? UpdatedAt   { get; init; }
}

public record SavePressItemRequest
{
    public string  Title       { get; init; } = "";
    public string? ImageUrl    { get; init; }
    public string  Description { get; init; } = "";
    public string? Source      { get; init; }
    public string? Url         { get; init; }
}
