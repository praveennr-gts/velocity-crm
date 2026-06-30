using System.Text.Json.Serialization;

namespace VelocityCRM.Core.Contacts;

/// <summary>
/// The agent's per-field merge choices from the comparison UI.
/// Only non-null fields are applied to the survivor; omitted fields keep the existing value.
/// <c>TagLabels</c> maps to <c>tag_labels</c> on the contact (frontend unions across the group).
/// <c>People</c> carries the reconciled member roster; each item with a non-null <c>Id</c>
/// gets its fields applied to the matching <c>people</c> row on the survivor.
/// </summary>
public record MergeFieldsRequest(
    string?            Name        = null,
    string?            FirstName   = null,
    string?            LastName    = null,
    string?            Email       = null,
    string?            Phone1      = null,
    string?            Phone1Type  = null,
    string?            Phone2      = null,
    string?            Phone2Type  = null,
    string?            Company     = null,
    string?            Title       = null,
    string?            Address     = null,
    string?            City        = null,
    string?            State       = null,
    string?            Zip         = null,
    string?            Country     = null,
    string?            Status      = null,
    string?            Source      = null,
    int?               Score       = null,
    string?            Notes       = null,
    DateOnly?          Birthday    = null,
    string?            Social      = null,
    string?            SocialType  = null,
    string[]?          Types       = null,
    [property: JsonPropertyName("tag_labels")] string[]? TagLabels = null,
    PersonMergeItem[]? People      = null);

/// <summary>
/// One member row in the agent's reconciled roster sent with <c>fields.people</c>.
/// <c>Id</c> is the UUID of the existing <c>people</c> row. When null the row is skipped —
/// this allows the frontend to include members whose DB id is not yet known without erroring.
/// </summary>
public record PersonMergeItem(
    Guid?     Id          = null,
    string?   Role        = null,
    string?   Name        = null,
    string?   Email       = null,
    string?   Phone1      = null,
    string?   Phone1Type  = null,
    string?   Phone2      = null,
    string?   Phone2Type  = null,
    string?   Company     = null,
    string?   Title       = null,
    DateOnly? Birthday    = null,
    string?   Address     = null,
    string?   City        = null,
    string?   State       = null,
    string?   Zip         = null,
    string?   Country     = null,
    string?   Social      = null,
    string?   SocialType  = null,
    string?   Website     = null);
