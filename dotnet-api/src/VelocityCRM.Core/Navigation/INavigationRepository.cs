namespace VelocityCRM.Core.Navigation;

public interface INavigationRepository
{
    Task<NavigationDto?>  GetAsync(Guid? orgId, Guid? appUserId, string websiteType);
    Task                  SavePagesAsync(Guid? orgId, Guid? appUserId, string websiteType, string? currentPages);
    Task                  SetServiceAreasValidAsync(Guid? orgId, Guid? appUserId, string websiteType, bool valid);
}
