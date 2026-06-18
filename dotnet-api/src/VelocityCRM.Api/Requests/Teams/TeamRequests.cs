using System.ComponentModel.DataAnnotations;

namespace VelocityCRM.Api.Requests.Teams;

public record CreateTeamRequest(
    [Required, MinLength(1), MaxLength(120)] string Name
);

public record RenameTeamRequest(
    [Required, MinLength(1), MaxLength(120)] string Name
);

public record AddMemberRequest(
    [Required] Guid UserId,
    bool IsLead = false
);

public record SetLeadRequest(bool IsLead);
