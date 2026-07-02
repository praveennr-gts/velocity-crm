namespace VelocityCRM.Core.Users;

public record OrgUser(
    Guid      Id,
    Guid      OrgId,
    string?   FirstName,
    string?   LastName,
    string?   Email,
    string?   Phone,
    string?   AgentTitle,
    string?   ProfileImageUrl,
    string    Role,
    string    Status,
    string    UserType,
    bool      CrmEnabled,
    DateTime  CreatedAt,
    DateTime? DeletedAt
);

public record PatchUserProfileRequest(
    string? FirstName,
    string? LastName,
    string? Phone,
    string? AgentTitle
);

public record PatchUserStatusRequest(string Status);

public record PatchUserRoleRequest(string Role);
