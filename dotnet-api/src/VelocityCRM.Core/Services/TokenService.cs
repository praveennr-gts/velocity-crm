using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using VelocityCRM.Core.Entities;
using VelocityCRM.Core.Interfaces;

namespace VelocityCRM.Core.Services;

public class TokenService(JwtOptions options) : ITokenService
{
    private static readonly JwtSecurityTokenHandler Handler = new();

    public string GenerateAccessToken(Agent agent, Guid? impersonatedBy = null)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(options.Secret));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new Claim(JwtRegisteredClaimNames.Sub,    agent.Id.ToString()),
            new Claim("org_id",                       agent.OrgId.ToString()),
            new Claim("record_type",                  agent.RecordType.ToString()),
            new Claim("crm_enabled",                  agent.CrmEnabled.ToString().ToLower()),
            new Claim("authorize_login_as",           agent.AuthorizeLoginAs.ToString().ToLower()),
            new Claim(JwtRegisteredClaimNames.Email,  agent.Email),
            new Claim(JwtRegisteredClaimNames.GivenName, agent.FirstName),
            new Claim(JwtRegisteredClaimNames.FamilyName, agent.LastName),
            new Claim(JwtRegisteredClaimNames.Jti,   Guid.NewGuid().ToString()),
        };

        if (impersonatedBy.HasValue)
            claims.Add(new Claim("impersonated_by", impersonatedBy.Value.ToString()));

        var token = new JwtSecurityToken(
            issuer: options.Issuer,
            audience: options.Audience,
            claims: claims,
            expires: DateTime.UtcNow.Add(options.AccessTokenLifetime),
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
    public string Secret { get; set; } = "";
    public string Issuer { get; set; } = "velocity-crm";
    public string Audience { get; set; } = "velocity-crm";
    public TimeSpan AccessTokenLifetime { get; set; } = TimeSpan.FromMinutes(15);
}
