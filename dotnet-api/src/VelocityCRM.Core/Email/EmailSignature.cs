namespace VelocityCRM.Core.Email;

public interface IEmailSignatureRepository
{
    Task<string?> GetAsync(Guid agentId);
    Task SetAsync(Guid agentId, string? signature);
}
