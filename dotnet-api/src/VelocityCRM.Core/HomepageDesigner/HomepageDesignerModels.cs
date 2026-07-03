namespace VelocityCRM.Core.HomepageDesigner;

public record SetupStatusDto(bool IsCompleted);

public record MarkSetupCompletedRequest(bool IsCompleted);

public record BrokerAddressDto(
    string? Address,
    string? City,
    string? State,
    string? Zipcode);

public record SaveBrokerAddressRequest(
    string? Address,
    string? City,
    string? State,
    string? Zipcode);
