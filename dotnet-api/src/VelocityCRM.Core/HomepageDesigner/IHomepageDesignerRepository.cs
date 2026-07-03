namespace VelocityCRM.Core.HomepageDesigner;

public interface IHomepageDesignerRepository
{
    // ── Setup completion status (broker only) ─────────────────────────────────
    Task<SetupStatusDto>  GetSetupStatusAsync(Guid orgId);
    Task                  MarkSetupCompletedAsync(Guid orgId, bool isCompleted);

    // ── Brokerage address (broker only) ───────────────────────────────────────
    Task<BrokerAddressDto?> GetAddressAsync(Guid orgId);
    Task                    SaveAddressAsync(Guid orgId, SaveBrokerAddressRequest req);
}
