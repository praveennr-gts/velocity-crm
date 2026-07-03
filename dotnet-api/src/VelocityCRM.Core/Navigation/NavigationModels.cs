namespace VelocityCRM.Core.Navigation;

public record NavigationDto(
    string?  CurrentPages,
    bool     AreServiceAreaNodesValid);

public record SaveNavigationRequest(string? CurrentPages);

public record SetServiceAreasValidRequest(bool AreServiceAreaNodesValid);
