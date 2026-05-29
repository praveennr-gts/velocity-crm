namespace VelocityCRM.Api.Requests.Deals;

public record CreateDealRequest(
    string    Title,
    Guid?     ContactId = null,
    decimal?  Value     = null,
    string    Stage     = "Prospect",
    string?   CloseDate = null,
    string?   Notes     = null);

public record UpdateDealRequest(
    string?   Title     = null,
    Guid?     ContactId = null,
    decimal?  Value     = null,
    string?   Stage     = null,
    string?   CloseDate = null,
    string?   Notes     = null);
