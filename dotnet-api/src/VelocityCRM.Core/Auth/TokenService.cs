using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace VelocityCRM.Core.Auth;

public class TokenService(JwtOptions options) : ITokenService
{
    private static readonly JwtSecurityTokenHandler Handler = new();

    public string GenerateAccessToken(Agent agent, Guid? impersonatedBy = null)
    {
        var key   = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(options.Secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub,        agent.Id.ToString()),
            new("org_id",                            agent.OrgId.ToString()),
            new("record_type",                       agent.RecordType.ToString()),
            new("crm_enabled",                       agent.CrmEnabled.ToString().ToLower()),
            new("authorize_login_as",                agent.AuthorizeLoginAs.ToString().ToLower()),
            new(JwtRegisteredClaimNames.Email,       agent.Email),
            new(JwtRegisteredClaimNames.GivenName,   agent.FirstName),
            new(JwtRegisteredClaimNames.FamilyName,  agent.LastName),
            new(JwtRegisteredClaimNames.Jti,         Guid.NewGuid().ToString()),
            // Location service needs idWebsite and idAccountGroup to build DX context
            new("id_website",       (agent.IdWebsite       ?? 0).ToString()),
            new("id_account_group", (agent.IdAccountGroup  ?? 0).ToString()),
        };

        if (impersonatedBy.HasValue)
            claims.Add(new Claim("impersonated_by", impersonatedBy.Value.ToString()));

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
