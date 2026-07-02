namespace VelocityCRM.Core.Auth;

public class AppUser
{
    public Guid    Id                  { get; set; }
    public Guid    OrgId               { get; set; }
    public int?    IdAppUser           { get; set; }  // legacy integer identity — passed to admin API via JWT
    public Guid    AuthenticationToken { get; set; }  // stable per-user UUID — passed to admin API via JWT
    public string  FirstName           { get; set; } = "";
    public string  LastName            { get; set; } = "";
    public string  Email               { get; set; } = "";
    public string  Role                { get; set; } = "agent"; // owner|admin|manager|agent
    public bool    CrmEnabled          { get; set; }
    public bool    AuthorizeLoginAs    { get; set; }
    public int?    IdWebsite           { get; set; }
    public int?    IdAccountGroup      { get; set; }
    public int?    IdAccount           { get; set; }
    public string? IdAgent             { get; set; }  // IdAgent string key — affinity/DX lookup
    public string? AccountHierarchy    { get; set; }
    public int?    IdAppUserContext    { get; set; }  // from app_user_contexts (default context)
    public string  UserType           { get; set; } = "agent"; // broker|agent — from app_user_contexts.user_type
    public DateTime  CreatedAt         { get; set; }
    public DateTime? DeletedAt         { get; set; }
}
