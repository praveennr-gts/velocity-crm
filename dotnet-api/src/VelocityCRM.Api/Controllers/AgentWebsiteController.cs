using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Core.AgentWebsite;
using VelocityCRM.Core.Payments;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/agent-website")]
[Authorize]
[Produces("application/json")]
public class AgentWebsiteController(
    IAgentWebsiteRepository repo,
    IStripeService           stripe,
    DbConnectionFactory      pgDb) : ControllerBase
{
    // ── JWT claim helpers ─────────────────────────────────────────────────────

    private int? IdAppUser =>
        int.TryParse(User.FindFirst("id_app_user")?.Value, out var i) && i > 0 ? i : null;

    private string? IdAgent =>
        User.FindFirst("id_agent")?.Value is { Length: > 0 } v ? v : null;

    private Guid? OrgId =>
        Guid.TryParse(User.FindFirst("org_id")?.Value, out var g) ? g : null;

    private IActionResult MissingUser() =>
        Unauthorized(new { status = false, message = "Missing or invalid id_app_user claim." });

    private IActionResult MissingAgent() =>
        Unauthorized(new { status = false, message = "Missing or invalid id_agent claim." });

    private IActionResult MissingOrg() =>
        Unauthorized(new { status = false, message = "Missing or invalid org_id claim." });

    private async Task<(Guid AppUserId, IActionResult? Error)> ResolveAppUserIdAsync()
    {
        if (IdAppUser is not { } idAppUser)
            return (Guid.Empty, MissingUser());

        using var pg = pgDb.Create();
        var appUserId = await pg.ExecuteScalarAsync<Guid?>(
            "SELECT id FROM public.app_users WHERE id_app_user = @idAppUser",
            new { idAppUser });

        if (appUserId is null || appUserId == Guid.Empty)
            return (Guid.Empty, BadRequest(new { status = false, message = "app_user not found." }));

        return (appUserId.Value, null);
    }

    // ── GET /api/agent-website/config ─────────────────────────────────────────

    [HttpGet("config")]
    public async Task<IActionResult> GetConfig()
    {
        if (IdAgent is not { } agentId) return MissingAgent();
        var (appUserId, err) = await ResolveAppUserIdAsync();
        if (err is not null) return err;

        var config = await repo.GetConfigAsync(appUserId, agentId);
        return Ok(new { status = true, data = config });
    }

    // ── GET /api/agent-website/activation ────────────────────────────────────

    [HttpGet("activation")]
    public async Task<IActionResult> GetActivationStatus()
    {
        var (appUserId, err) = await ResolveAppUserIdAsync();
        if (err is not null) return err;

        var activationStatus = await repo.GetActivationStatusAsync(appUserId);
        return Ok(new { status = true, data = activationStatus });
    }

    // ── POST /api/agent-website/activation ───────────────────────────────────

    [HttpPost("activation")]
    public async Task<IActionResult> Activate()
    {
        if (OrgId is not { } orgId) return MissingOrg();
        var (appUserId, err) = await ResolveAppUserIdAsync();
        if (err is not null) return err;

        await repo.ActivateAsync(appUserId, orgId);
        return Ok(new { status = true });
    }

    // ── DELETE /api/agent-website/activation ─────────────────────────────────

    [HttpDelete("activation")]
    public async Task<IActionResult> Deactivate()
    {
        var (appUserId, err) = await ResolveAppUserIdAsync();
        if (err is not null) return err;

        await repo.DeactivateAsync(appUserId);
        return Ok(new { status = true });
    }

    // ── GET /api/agent-website/plan ───────────────────────────────────────────

    [HttpGet("plan")]
    public async Task<IActionResult> GetPlan()
    {
        if (IdAgent is not { } agentId) return MissingAgent();
        var (appUserId, err) = await ResolveAppUserIdAsync();
        if (err is not null) return err;

        var activation = await repo.GetActivationStatusAsync(appUserId);
        var subs       = await stripe.GetActiveSubscriptionsAsync(IdAppUser!.Value);

        var agentSub = subs.FirstOrDefault(s =>
            s.Status is "active" or "trialing");

        return Ok(new { status = true, data = new AgentWebsitePlan(
            IsActive:       activation?.IsActive ?? false,
            SubscriptionId: agentSub?.SubscriptionId,
            PlanName:       agentSub?.PriceId) });
    }
}
