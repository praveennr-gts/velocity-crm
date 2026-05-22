using VelocityCRM.Core.Entities;

namespace VelocityCRM.Core.Interfaces;

public interface ITokenService
{
    string GenerateAccessToken(Agent agent, Guid? impersonatedBy = null);
    string GenerateOpaqueToken();
    string HashToken(string rawToken);
}
