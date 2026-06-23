using Microsoft.AspNetCore.Authorization;

namespace VelocityCRM.Api.Auth;

/// <summary>
/// Requirement: the JWT must contain a <c>permission</c> claim whose value equals <see cref="Key"/>.
/// Permissions are seeded in the <c>permissions</c> table and granted via <c>role_permissions</c>.
/// </summary>
public sealed class PermissionRequirement(string key) : IAuthorizationRequirement
{
    public string Key { get; } = key;
}
