using Dapper;
using VelocityCRM.Core.Email;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Email;

public class EmailSignatureRepository(DbConnectionFactory factory) : IEmailSignatureRepository
{
    public async Task<string?> GetAsync(Guid agentId)
    {
        using var conn = factory.Create();
        conn.Open();
        return await conn.ExecuteScalarAsync<string?>(
            "SELECT email_signature FROM public.app_user WHERE id = @AgentId",
            new { AgentId = agentId });
    }

    public async Task SetAsync(Guid agentId, string? signature)
    {
        using var conn = factory.Create();
        conn.Open();
        await conn.ExecuteAsync(
            "UPDATE public.app_user SET email_signature = @Signature WHERE id = @AgentId",
            new { AgentId = agentId, Signature = signature });
    }
}
