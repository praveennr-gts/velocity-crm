namespace VelocityCRM.Core.Auth;

public class AppUser
{
    public Guid    Id                  { get; set; }
    public Guid    OrgId               { get; set; }
    public int?    IdAppUser           { get; set; }  // legacy integer identity — IdAppUser
    public Guid    AuthenticationToken { get; set; }  // stable per-user UUID — AppUser.AuthenticationToken
    public string? ExternalId          { get; set; }
    public string  FirstName           { get; set; } = "";
    public string  LastName            { get; set; } = "";
    public string  Email               { get; set; } = "";
    public string  Role                 { get; set; } = "agent"; // owner|admin|manager|agent
    public int     RecordType          { get; set; } = 2;   // DEPRECATED — use Role; kept for legacy interop
    public bool    CrmEnabled          { get; set; }
    public bool    AuthorizeLoginAs    { get; set; }
    public string? RoleName            { get; set; }
    public int?    RoleId              { get; set; }
    public int?    IdWebsite           { get; set; }
    public int?    IdAccountGroup      { get; set; }
    public int?    IdAccount           { get; set; }
    public string? IdAgent             { get; set; }  // IdAgent string key — affinity/DX lookup
    public string? AccountHierarchy    { get; set; }
    public int?    IdAppUserContext    { get; set; }  // from app_user_contexts (default context)
    public DateTime  CreatedAt         { get; set; }
    public DateTime? DeletedAt         { get; set; }
}
