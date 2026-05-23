using VelocityCRM.Core.Entities;

namespace VelocityCRM.Core.Interfaces;

public interface ICredentialRepository
{
    Task<(Credential? Credential, Agent? Agent)> FindByEmailAsync(string email);
    Task<(Credential? Credential, Agent? Agent)> FindByAgentIdAsync(Guid agentId);
    Task CreateAsync(Guid agentId, string email, string passwordHash);
    Task UpdatePasswordHashAsync(Guid agentId, string newPasswordHash);
    Task ActivateAsync(Guid agentId, string passwordHash);
    Task SetActiveAsync(Guid agentId, bool active);
}
