using Microsoft.AspNetCore.Authorization;

namespace VelocityCRM.Api.Auth;

/// <summary>
/// Grants access when the authenticated user's JWT contains a <c>permission</c> claim
/// matching <see cref="PermissionRequirement.Key"/>. Permission keys are embedded at
/// token-issuance time by <c>IPermissionRepository.GetKeysByRoleAsync</c>.
/// </summary>
public sealed class PermissionHandler : AuthorizationHandler<PermissionRequirement>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        var granted = context.User.Claims
            .Any(c => c.Type == "permission" && c.Value == requirement.Key);

        if (granted)
            context.Succeed(requirement);

        return Task.CompletedTask;
    }
}
