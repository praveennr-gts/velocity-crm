using Dapper;
using VelocityCRM.Core.Teams;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Teams;

public class TeamRepository(DbConnectionFactory factory) : ITeamRepository
{
    public async Task<IEnumerable<Team>> ListAsync(Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<Team>(
            "SELECT * FROM public.teams WHERE org_id = @OrgId ORDER BY name",
            new { OrgId = orgId });
    }

    public async Task<Team?> GetAsync(Guid id, Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Team>(
            "SELECT * FROM public.teams WHERE id = @Id AND org_id = @OrgId",
            new { Id = id, OrgId = orgId });
    }

    public async Task<Team> CreateAsync(Guid orgId, string name)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleAsync<Team>("""
            INSERT INTO public.teams (org_id, name)
            VALUES (@OrgId, @Name)
            RETURNING *
            """, new { OrgId = orgId, Name = name });
    }

    public async Task<Team?> RenameAsync(Guid id, Guid orgId, string name)
    {
        using var conn = factory.Create();
        return await conn.QuerySingleOrDefaultAsync<Team>("""
            UPDATE public.teams
            SET name = @Name, updated_at = now()
            WHERE id = @Id AND org_id = @OrgId
            RETURNING *
            """, new { Id = id, OrgId = orgId, Name = name });
    }

    public async Task<bool> DeleteAsync(Guid id, Guid orgId)
    {
        using var conn = factory.Create();
        var n = await conn.ExecuteAsync(
            "DELETE FROM public.teams WHERE id = @Id AND org_id = @OrgId",
            new { Id = id, OrgId = orgId });
        return n > 0;
    }

    public async Task<IEnumerable<TeamMember>> GetMembersAsync(Guid teamId, Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<TeamMember>("""
            SELECT tm.id, tm.team_id, tm.user_id, tm.is_lead, tm.created_at,
                   u.first_name, u.last_name, u.email, u.role
            FROM   public.team_members tm
            JOIN   public.app_user     u  ON u.id  = tm.user_id
            JOIN   public.teams        t  ON t.id  = tm.team_id AND t.org_id = @OrgId
            WHERE  tm.team_id = @TeamId
            ORDER  BY u.first_name, u.last_name
            """, new { TeamId = teamId, OrgId = orgId });
    }

    public async Task<TeamMember> AddMemberAsync(Guid teamId, Guid orgId, Guid userId, bool isLead = false)
    {
        using var conn = factory.Create();
        var valid = await conn.ExecuteScalarAsync<bool>("""
            SELECT EXISTS (SELECT 1 FROM public.teams    WHERE id = @TeamId AND org_id = @OrgId)
               AND EXISTS (SELECT 1 FROM public.app_user WHERE id = @UserId AND org_id = @OrgId AND deleted_at IS NULL)
            """, new { TeamId = teamId, OrgId = orgId, UserId = userId });

        if (!valid)
            throw new InvalidOperationException("Team or user not found in this organisation.");

        var member = await conn.QuerySingleAsync<TeamMember>("""
            INSERT INTO public.team_members (team_id, user_id, is_lead)
            VALUES (@TeamId, @UserId, @IsLead)
            ON CONFLICT (team_id, user_id) DO UPDATE SET is_lead = EXCLUDED.is_lead
            RETURNING id, team_id, user_id, is_lead, created_at
            """, new { TeamId = teamId, UserId = userId, IsLead = isLead });

        // Enrich with user details
        var user = await conn.QuerySingleOrDefaultAsync(
            "SELECT first_name, last_name, email, role FROM public.app_user WHERE id = @UserId",
            new { UserId = userId });

        if (user is not null)
        {
            member.FirstName = user.first_name;
            member.LastName  = user.last_name;
            member.Email     = user.email;
            member.Role      = user.role;
        }

        return member;
    }

    public async Task<bool> RemoveMemberAsync(Guid teamId, Guid orgId, Guid userId)
    {
        using var conn = factory.Create();
        var n = await conn.ExecuteAsync("""
            DELETE FROM public.team_members tm
            USING  public.teams t
            WHERE  tm.team_id = t.id AND t.org_id = @OrgId
               AND tm.team_id = @TeamId AND tm.user_id = @UserId
            """, new { TeamId = teamId, OrgId = orgId, UserId = userId });
        return n > 0;
    }

    public async Task<bool> SetLeadAsync(Guid teamId, Guid orgId, Guid userId, bool isLead)
    {
        using var conn = factory.Create();
        var n = await conn.ExecuteAsync("""
            UPDATE public.team_members tm
            SET    is_lead = @IsLead
            FROM   public.teams t
            WHERE  tm.team_id = t.id AND t.org_id = @OrgId
               AND tm.team_id = @TeamId AND tm.user_id = @UserId
            """, new { TeamId = teamId, OrgId = orgId, UserId = userId, IsLead = isLead });
        return n > 0;
    }

    public async Task<IEnumerable<Team>> GetUserTeamsAsync(Guid userId, Guid orgId)
    {
        using var conn = factory.Create();
        return await conn.QueryAsync<Team>("""
            SELECT t.*
            FROM   public.teams        t
            JOIN   public.team_members tm ON tm.team_id = t.id AND tm.user_id = @UserId
            WHERE  t.org_id = @OrgId
            ORDER  BY t.name
            """, new { UserId = userId, OrgId = orgId });
    }
}
