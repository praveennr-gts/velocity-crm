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
    protected Guid   OrgId   => Guid.Parse(User.FindFirstValue("org_id")!);
    protected Guid   AgentId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub")!);
    protected string Role    => User.FindFirstValue(ClaimTypes.Role) ?? "agent";

    protected static PagedResult<T> Paged<T>(IEnumerable<T> items, int total, int from, int to)
        => new(items, total, from, to);
}
