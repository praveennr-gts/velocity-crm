// OrganizationsController — cross-tenant lookups for platform staff.
// Exposes endpoints used by mls_coordinator and platform_admin to
// search all organisations when selecting a client.

using Dapper;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Api.Common;
using VelocityCRM.Core.Auth;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/organizations")]
public class OrganizationsController(DbConnectionFactory db, IPlatformStaffRepository platformStaff) : ApiControllerBase
{
    // GET /api/organizations?q=anne
    // Returns all organisations that have a website (id_website IS NOT NULL),
    // filtered by name. Only accessible to platform staff (mls_coordinator or platform_admin).
    [HttpGet]
    public async Task<IActionResult> Search([FromQuery] string? q = null)
    {
        if (!IsMlsCoordinator)
            return Forbid();

        var staff = await platformStaff.FindByAppUserIdAsync(AgentId);
        if (staff is not null)
            await platformStaff.LogAccessAsync(
                staffId:     staff.Id,
                targetOrgId: null,
                action:      "organizations.search",
                reason:      q is not null ? $"q={q}" : null,
                ipAddress:   HttpContext.Connection.RemoteIpAddress?.ToString());

        using var conn = db.Create();
        var results = await conn.QueryAsync(
            """
            SELECT id_website AS "idWebsite", name
            FROM   public.organizations
            WHERE  id_website IS NOT NULL
              AND  (@Q IS NULL OR name ILIKE '%' || @Q || '%')
            ORDER  BY name
            LIMIT  50
            """,
            new { Q = string.IsNullOrWhiteSpace(q) ? (string?)null : q }
        );

        return Ok(results);
    }
}
