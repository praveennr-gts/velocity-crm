namespace VelocityCRM.Core.Teams;

public record Team(
    Guid     Id,
    Guid     OrgId,
    string   Name,
    DateTime CreatedAt,
    DateTime UpdatedAt
);

public class TeamMember
{
    public Guid      Id        { get; set; }
    public Guid      TeamId    { get; set; }
    public Guid      UserId    { get; set; }
    public bool      IsLead    { get; set; }
    public DateTime  CreatedAt { get; set; }
    // Enriched via JOIN on app_user
    public string?   FirstName { get; set; }
    public string?   LastName  { get; set; }
    public string?   Email     { get; set; }
    public string?   Role      { get; set; }
}

public interface ITeamRepository
{
    Task<IEnumerable<Team>>       ListAsync(Guid orgId);
    Task<Team?>                   GetAsync(Guid id, Guid orgId);
    Task<Team>                    CreateAsync(Guid orgId, string name);
    Task<Team?>                   RenameAsync(Guid id, Guid orgId, string name);
    Task<bool>                    DeleteAsync(Guid id, Guid orgId);
    Task<IEnumerable<TeamMember>> GetMembersAsync(Guid teamId, Guid orgId);
    Task<TeamMember>              AddMemberAsync(Guid teamId, Guid orgId, Guid userId, bool isLead = false);
    Task<bool>                    RemoveMemberAsync(Guid teamId, Guid orgId, Guid userId);
    Task<bool>                    SetLeadAsync(Guid teamId, Guid orgId, Guid userId, bool isLead);
    Task<IEnumerable<Team>>       GetUserTeamsAsync(Guid userId, Guid orgId);
}
