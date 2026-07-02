using Dapper;
using VelocityCRM.Core.Auth;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Auth;

public class CredentialRepository(DbConnectionFactory db) : ICredentialRepository
{
    private static class Sql
    {
        private const string SelectJoin = """
            SELECT
                c.id,           c.app_user_id,  c.email,        c.password_hash,
                c.email_verified, c.active,      c.created_at,   c.updated_at,
                a.id,           a.org_id,
                a.first_name,   a.last_name,     a.email,
                a.role,         a.crm_enabled,   a.authorize_login_as,
                a.id_website,   a.id_account_group, a.id_account,
                a.id_agent,     a.account_hierarchy,
                a.id_app_user,  a.authentication_token,
                a.created_at,   a.deleted_at,
                ctx.id_app_user_context,
                ctx.user_type
            FROM auth.credentials c
            JOIN public.app_user a ON a.id = c.app_user_id
            LEFT JOIN public.app_users u   ON u.id   = c.user_id
            LEFT JOIN public.app_user_contexts ctx
                   ON ctx.app_user_id = u.id AND ctx.is_default = true
            """;

        internal static string FindByEmail   => $"{SelectJoin} WHERE lower(c.email) = lower(@Email) AND a.deleted_at IS NULL";
        internal static string FindByAppUserId => $"{SelectJoin} WHERE c.app_user_id = @AppUserId AND a.deleted_at IS NULL";

        internal const string Create = """
            INSERT INTO auth.credentials (app_user_id, email, password_hash)
            VALUES (@AppUserId, @Email, @PasswordHash)
            ON CONFLICT (app_user_id) DO NOTHING
            """;

        internal const string UpdatePasswordHash = """
            UPDATE auth.credentials
               SET password_hash = @Hash, updated_at = now()
             WHERE app_user_id = @AppUserId
            """;

        internal const string Activate = """
            UPDATE auth.credentials
               SET password_hash = @Hash, active = true, email_verified = true, updated_at = now()
             WHERE app_user_id = @AppUserId
            """;

        internal const string SetActive = """
            UPDATE auth.credentials
               SET active = @Active, updated_at = now()
             WHERE app_user_id = @AppUserId
            """;

        internal const string WireUserId = """
            UPDATE auth.credentials c
               SET user_id    = u.id,
                   updated_at = now()
              FROM public.app_users u
             WHERE c.app_user_id = @AppUserId
               AND lower(u.email) = lower(c.email)
               AND c.user_id IS NULL
            """;
    }

    public async Task<(Credential? Credential, AppUser? AppUser)> FindByEmailAsync(string email)
    {
        using var conn = db.Create();
        var result = await conn.QueryAsync<Credential, AppUser, (Credential, AppUser)>(
            Sql.FindByEmail,
            (cred, appUser) => (cred, appUser),
            new { Email = email },
            splitOn: "id");

        var row = result.FirstOrDefault();
        return row == default ? (null, null) : (row.Item1, row.Item2);
    }

    public async Task<(Credential? Credential, AppUser? AppUser)> FindByAppUserIdAsync(Guid appUserId)
    {
        using var conn = db.Create();
        var result = await conn.QueryAsync<Credential, AppUser, (Credential, AppUser)>(
            Sql.FindByAppUserId,
            (cred, appUser) => (cred, appUser),
            new { AppUserId = appUserId },
            splitOn: "id");

        var row = result.FirstOrDefault();
        return row == default ? (null, null) : (row.Item1, row.Item2);
    }

    public async Task CreateAsync(Guid appUserId, string email, string passwordHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.Create,
            new { AppUserId = appUserId, Email = email, PasswordHash = passwordHash });
    }

    public async Task UpdatePasswordHashAsync(Guid appUserId, string newPasswordHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.UpdatePasswordHash,
            new { AppUserId = appUserId, Hash = newPasswordHash });
    }

    public async Task ActivateAsync(Guid appUserId, string passwordHash)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.Activate,
            new { AppUserId = appUserId, Hash = passwordHash });
    }

    public async Task SetActiveAsync(Guid appUserId, bool active)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.SetActive,
            new { AppUserId = appUserId, Active = active });
    }

    public async Task WireUserIdAsync(Guid appUserId)
    {
        using var conn = db.Create();
        await conn.ExecuteAsync(Sql.WireUserId, new { AppUserId = appUserId });
    }

    public async Task<Guid> RegisterAppUserAsync(RegisterData data)
    {
        using var conn = db.Create();
        conn.Open();
        using var tx = conn.BeginTransaction();

        // 1. Create a solo org for this registrant.
        var orgId = await conn.QuerySingleAsync<Guid>(
            """
            INSERT INTO public.organizations (name)
            VALUES (@Name)
            RETURNING id
            """,
            new { Name = $"{data.FirstName} {data.LastName}".Trim() },
            tx);

        // 2. Create the app_user row (inactive, pending verification).
        var appUserId = await conn.QuerySingleAsync<Guid>(
            """
            INSERT INTO public.app_user
                (org_id, first_name, last_name, email, phone,
                 role, status, crm_enabled, authorize_login_as, authentication_token)
            VALUES
                (@OrgId, @FirstName, @LastName, @Email, @Phone,
                 'agent', 'pending_verification', false, false, gen_random_uuid())
            RETURNING id
            """,
            new { OrgId = orgId, data.FirstName, data.LastName, data.Email, data.Phone },
            tx);

        // 3. Create the credential (inactive until email is verified).
        await conn.ExecuteAsync(
            """
            INSERT INTO auth.credentials (app_user_id, email, password_hash, active, email_verified)
            VALUES (@AppUserId, @Email, @PasswordHash, false, false)
            """,
            new { AppUserId = appUserId, data.Email, data.PasswordHash },
            tx);

        // 4. Insert service areas.
        foreach (var area in data.ServiceAreas)
        {
            await conn.ExecuteAsync(
                """
                INSERT INTO public.agent_service_areas (app_user_id, location_id, location_name)
                VALUES (@AppUserId, @LocationId, @LocationName)
                ON CONFLICT (app_user_id, location_id) DO NOTHING
                """,
                new { AppUserId = appUserId, LocationId = area.Id, LocationName = area.Name },
                tx);
        }

        tx.Commit();
        return appUserId;
    }

    public async Task ActivateByEmailVerificationAsync(Guid appUserId)
    {
        using var conn = db.Create();
        conn.Open();
        using var tx = conn.BeginTransaction();

        await conn.ExecuteAsync(
            """
            UPDATE auth.credentials
               SET active = true, email_verified = true, updated_at = now()
             WHERE app_user_id = @AppUserId
            """,
            new { AppUserId = appUserId }, tx);

        await conn.ExecuteAsync(
            """
            UPDATE public.app_user
               SET status           = 'active',
                   email_verified_at = now(),
                   crm_enabled      = true
             WHERE id = @AppUserId
            """,
            new { AppUserId = appUserId }, tx);

        tx.Commit();
    }
}
