namespace VelocityCRM.Core.Auth;

public interface ITokenService
{
    string GenerateAccessToken(AppUser appUser, int? idAppUserContext = null, PlatformStaff? platformStaff = null, Guid? impersonatedBy = null);
    string GenerateOpaqueToken();
    string HashToken(string rawToken);
}
