namespace VelocityCRM.Core.Auth;

public interface IPlatformStaffRepository
{
    Task<PlatformStaff?> FindByAppUserIdAsync(Guid appUserId);
    Task LogAccessAsync(Guid staffId, Guid? targetOrgId, string action, string? reason, string? ipAddress);
}
