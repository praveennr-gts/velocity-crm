namespace VelocityCRM.Api.Requests.Activities;

public record CreateActivityRequest(
    string    Type,
    string    D,
    Guid?     Id              = null,
    string?   ContactId       = null,
    string?   PersonId        = null,
    string?   Subtype         = null,
    string    Status          = "planned",
    string?   Dt              = null,
    int?      DurationMinutes = null,
    string?   Subject         = null,
    string?   Message         = null,
    string?   Location        = null,
    string    Source          = "crm",
    string?   Direction       = null,
    string?   ExternalId      = null,
    string?   ExternalEtag    = null);

public record UpdateActivityRequest(
    string?   ContactId       = null,
    string?   PersonId        = null,
    string?   Type            = null,
    string?   Subtype         = null,
    string?   Status          = null,
    string?   D               = null,
    string?   Dt              = null,
    int?      DurationMinutes = null,
    string?   Subject         = null,
    string?   Message         = null,
    string?   Location        = null,
    string?   Source          = null,
    string?   Direction       = null,
    string?   ExternalId      = null,
    string?   ExternalEtag    = null);
