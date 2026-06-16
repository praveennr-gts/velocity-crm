// OrganizationsController — cross-tenant lookups for admin roles.
// Currently exposes one endpoint used by the mls-coordinator role
// to search all organisations when selecting a client.

using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/organizations")]
[Authorize]
public class OrganizationsController(DbConnectionFactory db) : ControllerBase
{
    // GET /api/organizations?q=anne
    // Returns all organisations that have a website (id_website IS NOT NULL),
    // filtered by name. Only accessible to the mls-coordinator role.
    [HttpGet]
    public async Task<IActionResult> Search([FromQuery] string? q = null)
    {
        var roleName = User.FindFirst("role_name")?.Value ?? "";
        if (roleName != "mls-coordinator")
            return Forbid();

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
