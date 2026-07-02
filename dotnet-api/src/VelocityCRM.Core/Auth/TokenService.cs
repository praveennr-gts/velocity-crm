using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace VelocityCRM.Core.Auth;

public class TokenService(JwtOptions options) : ITokenService
{
    private static readonly JwtSecurityTokenHandler Handler = new();

    public string GenerateAccessToken(AppUser appUser, int? idAppUserContext = null, PlatformStaff? platformStaff = null, Guid? impersonatedBy = null, IReadOnlyList<string>? permissions = null)
    {
        var key   = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(options.Secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub,        appUser.Id.ToString()),
            new("org_id",                            appUser.OrgId.ToString()),
            new("user_type",                         appUser.UserType),
            new("role",                              appUser.Role),
            new("crm_enabled",                       appUser.CrmEnabled.ToString().ToLower()),
            new("authorize_login_as",                appUser.AuthorizeLoginAs.ToString().ToLower()),
            new(JwtRegisteredClaimNames.Email,       appUser.Email),
            new(JwtRegisteredClaimNames.GivenName,   appUser.FirstName),
            new(JwtRegisteredClaimNames.FamilyName,  appUser.LastName),
            new(JwtRegisteredClaimNames.Jti,         Guid.NewGuid().ToString()),
            // Legacy interop — passed directly to admin API, DX service, microservices
            new("id_app_user",            (appUser.IdAppUser           ?? 0).ToString()),
            new("authentication_token",    appUser.AuthenticationToken.ToString()),
            new("id_app_user_context",    (idAppUserContext             ?? 0).ToString()),
            new("id_agent",                appUser.IdAgent              ?? ""),
            new("account_hierarchy",       appUser.AccountHierarchy     ?? ""),
        };

        // Nullable site-identity claims: omit entirely when null/zero so the
        // frontend's ?? fallbacks work correctly (0 from a null DB column would
        // otherwise propagate and override those fallbacks).
        if (appUser.IdWebsite      is > 0) claims.Add(new Claim("id_website",       appUser.IdWebsite.Value.ToString()));
        if (appUser.IdAccountGroup is > 0) claims.Add(new Claim("id_account_group", appUser.IdAccountGroup.Value.ToString()));
        if (appUser.IdAccount      is > 0) claims.Add(new Claim("id_account",       appUser.IdAccount.Value.ToString()));

        // Platform staff claims — omitted entirely for regular org users.
        // Only Gabriels staff members have a platform.staff row.
        if (platformStaff is not null)
        {
            claims.Add(new Claim("platform_role",   platformStaff.PlatformRole));
            claims.Add(new Claim("can_impersonate", platformStaff.CanImpersonate.ToString().ToLower()));
        }

        if (impersonatedBy.HasValue)
            claims.Add(new Claim("impersonated_by", impersonatedBy.Value.ToString()));

        if (permissions is { Count: > 0 })
            foreach (var permKey in permissions)
                claims.Add(new Claim("permission", permKey));

        var token = new JwtSecurityToken(
            issuer:             options.Issuer,
            audience:           options.Audience,
            claims:             claims,
            expires:            DateTime.UtcNow.Add(options.AccessTokenLifetime),
            signingCredentials: creds);

        return Handler.WriteToken(token);
    }

    public string GenerateOpaqueToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(48);
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    public string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(bytes).ToLower();
    }
}

public class JwtOptions
{
    public string   Secret              { get; set; } = "";
    public string   Issuer              { get; set; } = "velocity-crm";
    public string   Audience            { get; set; } = "velocity-crm";
    public TimeSpan AccessTokenLifetime { get; set; } = TimeSpan.FromMinutes(15);
}
