using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using VelocityCRM.Core.Auth;

namespace VelocityCRM.Api.Controllers;

/// <summary>Authentication — login, token refresh, logout, password management, invites, impersonation.</summary>
[ApiController]
[Route("api/auth")]
[Produces("application/json")]
public class AuthController(IAuthService authService) : ControllerBase
{
    /// <summary>Authenticate with email and password. Returns an access + refresh token pair.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-sensitive")]
    [ProducesResponseType(typeof(TokenPair), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "Email and password are required." });

        try
        {
            var ip     = HttpContext.Connection.RemoteIpAddress?.ToString();
            var ua     = Request.Headers.UserAgent.ToString();
            var tokens = await authService.LoginAsync(req.Email, req.Password, ip, ua);
            return Ok(tokens);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>Exchange a valid refresh token for a new access + refresh token pair. The old refresh token is revoked.</summary>
    [HttpPost("refresh")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(TokenPair), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> Refresh([FromBody] RefreshRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.RefreshToken))
            return BadRequest(new { error = "Refresh token is required." });

        try
        {
            var ip     = HttpContext.Connection.RemoteIpAddress?.ToString();
            var ua     = Request.Headers.UserAgent.ToString();
            var tokens = await authService.RefreshAsync(req.RefreshToken, ip, ua);
            return Ok(tokens);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>Revoke a refresh token, ending the current session. Always returns 204 regardless of whether the token existed.</summary>
    [HttpPost("logout")]
    [AllowAnonymous]
    [ProducesResponseType(204)]
    public async Task<IActionResult> Logout([FromBody] RefreshRequest req)
    {
        if (!string.IsNullOrWhiteSpace(req.RefreshToken))
            await authService.LogoutAsync(req.RefreshToken);

        return NoContent();
    }

    /// <summary>Revoke all refresh tokens for the authenticated user, ending every active session.</summary>
    [HttpPost("logout-all")]
    [Authorize]
    [ProducesResponseType(204)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> LogoutAll()
    {
        var agentId = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub")
            ?? throw new InvalidOperationException("sub claim missing"));

        await authService.LogoutAllAsync(agentId);
        return NoContent();
    }

    /// <summary>Change the authenticated user's password. Requires the current password. Revokes all sessions.</summary>
    [HttpPost("change-password")]
    [Authorize]
    [ProducesResponseType(204)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.CurrentPassword) || string.IsNullOrWhiteSpace(req.NewPassword))
            return BadRequest(new { error = "Current and new passwords are required." });

        if (req.NewPassword.Length < 8)
            return BadRequest(new { error = "New password must be at least 8 characters." });

        var agentId = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub")!);

        try
        {
            await authService.ChangePasswordAsync(agentId, req.CurrentPassword, req.NewPassword);
            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>
    /// Request a password reset email. Always returns 204 — even if the email is not found —
    /// to prevent user enumeration. In development the reset link is logged to the console.
    /// </summary>
    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-sensitive")]
    [ProducesResponseType(204)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Email))
            return BadRequest(new { error = "Email is required." });

        await authService.ForgotPasswordAsync(req.Email);
        return NoContent();
    }

    /// <summary>
    /// Set a new password using a password reset token from the email link.
    /// Token is single-use and expires in 1 hour. Revokes all existing sessions.
    /// </summary>
    [HttpPost("reset-password")]
    [AllowAnonymous]
    [ProducesResponseType(204)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Token) || string.IsNullOrWhiteSpace(req.NewPassword))
            return BadRequest(new { error = "Token and new password are required." });

        if (req.NewPassword.Length < 8)
            return BadRequest(new { error = "Password must be at least 8 characters." });

        try
        {
            await authService.ResetPasswordAsync(req.Token, req.NewPassword);
            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>
    /// Self-registration. Creates a new solo org + pending account and sends a verification email.
    /// Always returns 200 with the same message regardless of whether the email already exists
    /// (no account enumeration). The account is inactive until the email link is clicked.
    /// </summary>
    [HttpPost("register")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-sensitive")]
    [ProducesResponseType(200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> Register([FromBody] RegisterRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name))
            return BadRequest(new { error = "Name is required." });

        if (string.IsNullOrWhiteSpace(req.Email))
            return BadRequest(new { error = "Email is required." });

        if (string.IsNullOrWhiteSpace(req.Password) || req.Password.Length < 8)
            return BadRequest(new { error = "Password must be at least 8 characters." });

        await authService.RegisterAsync(req.Name, req.Email, req.Phone, req.ServiceAreas, req.Password);
        return Ok(new { message = "Check your email to verify your account." });
    }

    /// <summary>
    /// Consume an email verification token from the signup link. Activates the account.
    /// After success the user can log in via POST /api/auth/login.
    /// </summary>
    [HttpPost("verify-email")]
    [AllowAnonymous]
    [ProducesResponseType(204)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Token))
            return BadRequest(new { error = "Token is required." });

        try
        {
            await authService.VerifyEmailAsync(req.Token);
            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>
    /// Re-send the email verification link for a pending account.
    /// Always returns 200 with the same message regardless of whether the email exists
    /// (no account enumeration). Invalidates the previous token before issuing a new one.
    /// </summary>
    [HttpPost("resend-verification")]
    [AllowAnonymous]
    [EnableRateLimiting("auth-sensitive")]
    [ProducesResponseType(200)]
    [ProducesResponseType(400)]
    public async Task<IActionResult> ResendVerification([FromBody] ResendVerificationRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Email))
            return BadRequest(new { error = "Email is required." });

        await authService.ResendVerificationAsync(req.Email);
        return Ok(new { message = "If an account exists for that address, a new verification link is on its way." });
    }

    /// <summary>
    /// Admin only. Send an invite email to an agent so they can set their password and activate
    /// their account. Returns the invite link — useful for sharing manually or testing via Swagger.
    /// Token expires in 7 days.
    /// </summary>
    [HttpPost("invite")]
    [Authorize(Policy = "RequireAdmin")]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> Invite([FromBody] InviteRequest req)
    {
        var adminId = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub")
            ?? throw new InvalidOperationException("sub claim missing"));

        try
        {
            var (inviteLink, expiresAt) = await authService.InviteAgentAsync(adminId, req.TargetAgentId);
            return Ok(new { invite_link = inviteLink, expires_at = expiresAt });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>
    /// Redeem an invite token and set the initial password. Activates the account.
    /// After success, use POST /api/auth/login to get a session.
    /// </summary>
    [HttpPost("invite/redeem")]
    [AllowAnonymous]
    [ProducesResponseType(204)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> RedeemInvite([FromBody] RedeemInviteRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Token) || string.IsNullOrWhiteSpace(req.Password))
            return BadRequest(new { error = "Token and password are required." });

        if (req.Password.Length < 8)
            return BadRequest(new { error = "Password must be at least 8 characters." });

        try
        {
            await authService.RedeemInviteAsync(req.Token, req.Password);
            return NoContent();
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>
    /// Exchange a valid access token for a fresh token pair that reflects current DB values.
    /// Use this when an existing token may carry stale claims (e.g. after a data migration).
    /// The caller must present a valid Bearer token — no request body needed.
    /// </summary>
    [HttpPost("reissue")]
    [Authorize]
    [ProducesResponseType(typeof(TokenPair), 200)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> Reissue()
    {
        var appUserId = Guid.Parse(
            User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub")
            ?? throw new InvalidOperationException("sub claim missing"));

        try
        {
            var ip     = HttpContext.Connection.RemoteIpAddress?.ToString();
            var ua     = Request.Headers.UserAgent.ToString();
            var tokens = await authService.ReissueAsync(appUserId, ip, ua);
            return Ok(tokens);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>Return all JWT claims for the authenticated user. Useful for debugging token contents.</summary>
    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    public IActionResult Me()
    {
        // Returns structured user object for the Next.js app's session sync.
        var sub   = User.FindFirst("sub")?.Value
                 ?? User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value ?? "";
        var orgId = User.FindFirst("org_id")?.Value ?? "";
        var name  = User.FindFirst(System.Security.Claims.ClaimTypes.Name)?.Value
                 ?? User.FindFirst("name")?.Value ?? "";
        var email = User.FindFirst(System.Security.Claims.ClaimTypes.Email)?.Value
                 ?? User.FindFirst("email")?.Value ?? "";
        var role           = User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value
                          ?? User.FindFirst("role")?.Value ?? "agent";
        var userType       = User.FindFirst("user_type")?.Value ?? "agent";
        var idWebsiteRaw          = User.FindFirst("id_website")?.Value;
        var idAccountGroupRaw     = User.FindFirst("id_account_group")?.Value;
        var idAppUserRaw          = User.FindFirst("id_app_user")?.Value;
        var authenticationToken   = User.FindFirst("authentication_token")?.Value ?? "";
        var idAppUserContextRaw   = User.FindFirst("id_app_user_context")?.Value;
        var idAccountRaw          = User.FindFirst("id_account")?.Value;
        var idAgent               = User.FindFirst("id_agent")?.Value ?? "";
        var accountHierarchy      = User.FindFirst("account_hierarchy")?.Value ?? "";
        var platformRole          = User.FindFirst("platform_role")?.Value;
        var canImpersonateRaw     = User.FindFirst("can_impersonate")?.Value;
        var permissions           = User.FindAll("permission").Select(c => c.Value).ToArray();
        int? idWebsite            = idWebsiteRaw        != null ? int.Parse(idWebsiteRaw)        : null;
        int? idAccountGroup       = idAccountGroupRaw   != null ? int.Parse(idAccountGroupRaw)   : null;
        int? idAppUser            = idAppUserRaw        != null ? int.Parse(idAppUserRaw)        : null;
        int? idAppUserContext      = idAppUserContextRaw != null ? int.Parse(idAppUserContextRaw) : null;
        int? idAccount            = idAccountRaw        != null ? int.Parse(idAccountRaw)        : null;
        bool? canImpersonate      = canImpersonateRaw   != null ? bool.Parse(canImpersonateRaw)  : null;
        return Ok(new {
            id = sub, orgId, name, email, role, userType,
            platformRole, canImpersonate,
            idWebsite, idAccountGroup, idAccount,
            idAppUser, authenticationToken, idAppUserContext,
            idAgent, accountHierarchy,
            permissions,
        });
    }

    /// <summary>
    /// Admin only. Create a one-time impersonation token for the target agent.
    /// Share the link: /impersonate?token=&lt;token&gt;
    /// Token is valid for 24 hours and can only be redeemed once.
    /// </summary>
    [HttpPost("impersonate")]
    [Authorize(Policy = "RequireAdmin")]
    [ProducesResponseType(200)]
    [ProducesResponseType(401)]
    [ProducesResponseType(404)]
    public async Task<IActionResult> CreateImpersonateToken([FromBody] ImpersonateRequest req)
    {
        var adminId = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub")
            ?? throw new InvalidOperationException("sub claim missing"));

        try
        {
            var (token, expiresAt) = await authService.CreateImpersonateTokenAsync(adminId, req.TargetAgentId);
            return Ok(new { token, expires_at = expiresAt });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }

    /// <summary>
    /// Redeem a one-time impersonation token. No authentication required.
    /// Returns a full token pair for the target agent. The access token carries an
    /// impersonated_by claim set to the admin's agent ID for audit purposes.
    /// </summary>
    [HttpPost("impersonate/redeem")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(TokenPair), 200)]
    [ProducesResponseType(400)]
    [ProducesResponseType(401)]
    public async Task<IActionResult> RedeemImpersonateToken([FromBody] RedeemImpersonateRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Token))
            return BadRequest(new { error = "Token is required." });

        try
        {
            var ip     = HttpContext.Connection.RemoteIpAddress?.ToString();
            var ua     = Request.Headers.UserAgent.ToString();
            var tokens = await authService.RedeemImpersonateTokenAsync(req.Token, ip, ua);
            return Ok(tokens);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { error = ex.Message });
        }
    }
}

public record RegisterRequest(string Name, string Email, string? Phone, IReadOnlyList<ServiceAreaItem>? ServiceAreas, string Password);
public record VerifyEmailRequest(string Token);
public record ResendVerificationRequest(string Email);
public record LoginRequest(string Email, string Password);
public record RefreshRequest(string RefreshToken);
public record ChangePasswordRequest(string CurrentPassword, string NewPassword);
public record ForgotPasswordRequest(string Email);
public record ResetPasswordRequest(string Token, string NewPassword);
public record InviteRequest(Guid TargetAgentId);
public record RedeemInviteRequest(string Token, string Password);
public record ImpersonateRequest(Guid TargetAgentId);
public record RedeemImpersonateRequest(string Token);
