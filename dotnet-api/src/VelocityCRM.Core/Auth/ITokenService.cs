namespace VelocityCRM.Core.Auth;

public interface ITokenService
{
    string GenerateAccessToken(Agent agent, Guid? impersonatedBy = null);
    string GenerateOpaqueToken();
    string HashToken(string rawToken);
}
