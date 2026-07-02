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

public record UserContext(
    Guid      Id,
    string    Name,
    string    UserType,
    bool      IsDefault,
    bool      IsActive,
    int?      IdWebsite,
    int       IdAccountGroup,
    int       IdAccount,
    string?   IdAgent,
    string?   AccountHierarchy,
    DateTime  CreatedAt,
    DateTime  UpdatedAt
);

public record AddContextRequest(
    string  Name,
    string  UserType,
    int?    IdWebsite        = null,
    int?    IdAccountGroup   = null,
    int?    IdAccount        = null,
    string? IdAgent          = null,
    string? AccountHierarchy = null
);

public record PatchUserProfileRequest(
    string? FirstName,
    string? LastName,
    string? Phone,
    string? AgentTitle
);

public record PatchUserStatusRequest(string Status);

public record PatchUserRoleRequest(string Role);
