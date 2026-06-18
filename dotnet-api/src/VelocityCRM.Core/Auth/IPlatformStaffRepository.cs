namespace VelocityCRM.Core.Auth;

public interface IPlatformStaffRepository
{
    Task<PlatformStaff?> FindByAppUserIdAsync(Guid appUserId);
}
