using Microsoft.AspNetCore.Authorization;
using VelocityCRM.Api.Auth;

namespace VelocityCRM.Api.Common;

/// <summary>
/// Declarative permission gate. Fails with 403 if the authenticated user's JWT does not
/// contain a <c>permission</c> claim equal to <paramref name="key"/>.
///
/// Usage:
/// <code>
/// [RequirePermission("manage-mls-action-button")]
/// public IActionResult MyEndpoint() { ... }
/// </code>
///
/// Permissions are seeded in the <c>permissions</c> DB table and granted to roles via
/// <c>role_permissions</c>. They are embedded into the JWT at login/refresh by
/// <c>AuthService.IssueTokenPairAsync</c>.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = true)]
public sealed class RequirePermissionAttribute(string key)
    : AuthorizeAttribute, IAuthorizationRequirementData
{
    public IEnumerable<IAuthorizationRequirement> GetRequirements()
    {
        yield return new PermissionRequirement(key);
    }
}
