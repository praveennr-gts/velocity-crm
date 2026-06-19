using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Core.Common;

namespace VelocityCRM.Api.Common;

[ApiController]
[Authorize]
[Produces("application/json")]
public abstract class ApiControllerBase : ControllerBase
{
    protected Guid    OrgId   => Guid.Parse(User.FindFirstValue("org_id")!);
    protected Guid    AgentId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub")!);
    protected string  Role    => User.FindFirstValue(ClaimTypes.Role) ?? "agent";

    // Platform-level identity (Gabriels staff only — null for all regular org users)
    protected string? PlatformRole    => User.FindFirstValue("platform_role");
    protected bool    IsPlatformAdmin  => PlatformRole == "platform_admin";
    protected bool    IsMlsCoordinator => PlatformRole is "platform_admin" or "mls_coordinator";
    protected bool    CanImpersonate   => IsPlatformAdmin &&
                                          bool.TryParse(User.FindFirstValue("can_impersonate"), out var v) && v;

    protected static PagedResult<T> Paged<T>(IEnumerable<T> items, int total, int from, int to)
        => new(items, total, from, to);
}
