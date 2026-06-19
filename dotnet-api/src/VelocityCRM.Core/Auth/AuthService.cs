namespace VelocityCRM.Core.Auth;

public class AuthService(
    ICredentialRepository credentialRepo,
    ITokenRepository tokenRepo,
    ITokenService tokenService,
    IEmailService emailService,
    IPlatformStaffRepository platformStaffRepo,
    IPermissionRepository permissionRepo,
    AuthOptions options) : IAuthService
{
    public async Task<TokenPair> LoginAsync(string email, string password,
        string? ipAddress, string? userAgent)
    {
        var (credential, appUser) = await credentialRepo.FindByEmailAsync(email);

        if (credential is null || appUser is null || !credential.Active || appUser.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Invalid credentials.");

        if (!BCrypt.Net.BCrypt.EnhancedVerify(password, credential.PasswordHash))
            throw new UnauthorizedAccessException("Invalid credentials.");

        if (!appUser.CrmEnabled)
            throw new UnauthorizedAccessException("CRM access is not enabled for this account.");

        return await IssueTokenPairAsync(appUser, ipAddress, userAgent);
    }

    public async Task<TokenPair> RefreshAsync(string refreshToken,
        string? ipAddress, string? userAgent)
    {
        var tokenHash = tokenService.HashToken(refreshToken);
        var stored    = await tokenRepo.ValidateRefreshTokenAsync(tokenHash);

        if (stored is null)
            throw new UnauthorizedAccessException("Refresh token is invalid or expired.");

        await tokenRepo.RevokeRefreshTokenAsync(tokenHash);

        var (credential, appUser) = await credentialRepo.FindByAppUserIdAsync(stored.Value.AppUserId);

        if (credential is null || appUser is null || !credential.Active || appUser.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Account is inactive.");

        if (!appUser.CrmEnabled)
            throw new UnauthorizedAccessException("CRM access is not enabled for this account.");

        return await IssueTokenPairAsync(appUser, ipAddress, userAgent);
    }

    public async Task LogoutAsync(string refreshToken)
    {
        var tokenHash = tokenService.HashToken(refreshToken);
        await tokenRepo.RevokeRefreshTokenAsync(tokenHash);
    }

    public async Task LogoutAllAsync(Guid appUserId)
        => await tokenRepo.RevokeAllRefreshTokensAsync(appUserId);

    public async Task ChangePasswordAsync(Guid appUserId, string currentPassword, string newPassword)
    {
        var (credential, _) = await credentialRepo.FindByAppUserIdAsync(appUserId);

        if (credential is null)
            throw new UnauthorizedAccessException("Account not found.");

        if (!BCrypt.Net.BCrypt.EnhancedVerify(currentPassword, credential.PasswordHash))
            throw new UnauthorizedAccessException("Current password is incorrect.");

        var newHash = BCrypt.Net.BCrypt.EnhancedHashPassword(newPassword, 12);
        await credentialRepo.UpdatePasswordHashAsync(appUserId, newHash);
        await tokenRepo.RevokeAllRefreshTokensAsync(appUserId);
    }

    public async Task ForgotPasswordAsync(string email)
    {
        var (credential, appUser) = await credentialRepo.FindByEmailAsync(email);

        // Silent return — never reveal whether an email exists
        if (credential is null || appUser is null || !credential.Active || appUser.DeletedAt.HasValue)
            return;

        var rawToken  = tokenService.GenerateOpaqueToken();
        var tokenHash = tokenService.HashToken(rawToken);
        var expiresAt = DateTime.UtcNow.Add(options.PasswordResetTokenLifetime);

        await tokenRepo.StorePasswordResetTokenAsync(appUser.Id, tokenHash, expiresAt);

        var resetLink = $"{options.AppBaseUrl}/reset-password?token={rawToken}";
        await emailService.SendPasswordResetAsync(
            credential.Email,
            $"{appUser.FirstName} {appUser.LastName}".Trim(),
            resetLink);
    }

    public async Task ResetPasswordAsync(string rawToken, string newPassword)
    {
        var tokenHash  = tokenService.HashToken(rawToken);
        var appUserId  = await tokenRepo.ValidatePasswordResetTokenAsync(tokenHash);

        if (appUserId is null)
            throw new UnauthorizedAccessException("Reset token is invalid or expired.");

        await tokenRepo.MarkPasswordResetTokenUsedAsync(tokenHash);

        var newHash = BCrypt.Net.BCrypt.EnhancedHashPassword(newPassword, 12);
        await credentialRepo.UpdatePasswordHashAsync(appUserId.Value, newHash);
        await tokenRepo.RevokeAllRefreshTokensAsync(appUserId.Value);
    }

    public async Task<(string InviteLink, DateTime ExpiresAt)> InviteAgentAsync(
        Guid adminId, Guid targetId)
    {
        var (_, admin) = await credentialRepo.FindByAppUserIdAsync(adminId);

        if (admin is null || admin.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Admin account not found.");

        if (admin.Role is not ("owner" or "admin"))
            throw new UnauthorizedAccessException("Only admin accounts can send invites.");

        var (_, target) = await credentialRepo.FindByAppUserIdAsync(targetId);

        if (target is null || target.DeletedAt.HasValue)
            throw new KeyNotFoundException("User not found.");

        var rawToken  = tokenService.GenerateOpaqueToken();
        var tokenHash = tokenService.HashToken(rawToken);
        var expiresAt = DateTime.UtcNow.Add(options.InviteTokenLifetime);

        await tokenRepo.StoreInviteTokenAsync(targetId, tokenHash, expiresAt,
            invitedBy: adminId,
            orgId:     admin.OrgId,
            role:      target.Role,
            email:     target.Email);

        var inviteLink = $"{options.AppBaseUrl}/set-password?token={rawToken}";
        await emailService.SendInviteAsync(
            target.Email,
            $"{target.FirstName} {target.LastName}".Trim(),
            inviteLink,
            $"{admin.FirstName} {admin.LastName}".Trim());

        return (inviteLink, expiresAt);
    }

    public async Task RedeemInviteAsync(string rawToken, string newPassword)
    {
        var tokenHash  = tokenService.HashToken(rawToken);
        var appUserId  = await tokenRepo.ValidateInviteTokenAsync(tokenHash);

        if (appUserId is null)
            throw new UnauthorizedAccessException("Invite token is invalid or expired.");

        await tokenRepo.MarkInviteTokenUsedAsync(tokenHash);

        var newHash = BCrypt.Net.BCrypt.EnhancedHashPassword(newPassword, 12);
        await credentialRepo.ActivateAsync(appUserId.Value, newHash);
        await credentialRepo.WireUserIdAsync(appUserId.Value);
    }

    public async Task<(string Token, DateTime ExpiresAt)> CreateImpersonateTokenAsync(
        Guid adminId, Guid targetId)
    {
        var (_, admin) = await credentialRepo.FindByAppUserIdAsync(adminId);
        if (admin is null || admin.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Admin account not found.");

        if (admin.Role is not ("owner" or "admin"))
            throw new UnauthorizedAccessException("Only admin accounts can create impersonation tokens.");

        var (_, target) = await credentialRepo.FindByAppUserIdAsync(targetId);
        if (target is null || target.DeletedAt.HasValue)
            throw new KeyNotFoundException("Target user not found.");

        if (!target.AuthorizeLoginAs)
            throw new UnauthorizedAccessException("This account does not permit impersonation.");

        var rawToken  = tokenService.GenerateOpaqueToken();
        var tokenHash = tokenService.HashToken(rawToken);
        var expiresAt = DateTime.UtcNow.Add(options.ImpersonateTokenLifetime);

        await tokenRepo.StoreImpersonateTokenAsync(targetId, adminId, tokenHash, expiresAt);
        return (rawToken, expiresAt);
    }

    public async Task<TokenPair> RedeemImpersonateTokenAsync(string rawToken,
        string? ipAddress, string? userAgent)
    {
        var tokenHash = tokenService.HashToken(rawToken);
        var stored    = await tokenRepo.ValidateImpersonateTokenAsync(tokenHash);

        if (stored is null)
            throw new UnauthorizedAccessException("Impersonation token is invalid or expired.");

        await tokenRepo.MarkImpersonateTokenUsedAsync(tokenHash);

        var (_, target) = await credentialRepo.FindByAppUserIdAsync(stored.Value.TargetAppUserId);
        if (target is null || target.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Target account is inactive.");

        return await IssueTokenPairAsync(target, ipAddress, userAgent,
            impersonatedBy: stored.Value.CreatedBy);
    }

    public async Task<TokenPair> ReissueAsync(Guid appUserId, string? ipAddress, string? userAgent)
    {
        var (credential, appUser) = await credentialRepo.FindByAppUserIdAsync(appUserId);

        if (credential is null || appUser is null || !credential.Active || appUser.DeletedAt.HasValue)
            throw new UnauthorizedAccessException("Account is inactive.");

        if (!appUser.CrmEnabled)
            throw new UnauthorizedAccessException("CRM access is not enabled for this account.");

        return await IssueTokenPairAsync(appUser, ipAddress, userAgent);
    }

    public async Task RegisterAsync(string name, string email, string? phone, string? serviceArea, string password)
    {
        // Silent return if email is already registered — no account enumeration.
        var (existing, _) = await credentialRepo.FindByEmailAsync(email);
        if (existing is not null) return;

        var parts     = name.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries);
        var firstName = parts[0];
        var lastName  = parts.Length > 1 ? parts[1] : "";

        var passwordHash = BCrypt.Net.BCrypt.EnhancedHashPassword(password, 12);
        var appUserId    = await credentialRepo.RegisterAppUserAsync(new RegisterData(
            firstName, lastName, email, phone?.Trim() is { Length: > 0 } p ? p : null,
            serviceArea?.Trim() is { Length: > 0 } sa ? sa : null, passwordHash));

        var rawToken  = tokenService.GenerateOpaqueToken();
        var expiresAt = DateTime.UtcNow.Add(options.VerificationTokenLifetime);
        await tokenRepo.StoreEmailVerificationTokenAsync(appUserId, rawToken, expiresAt);

        var verifyLink = $"{options.AppBaseUrl}/verify-email?token={rawToken}";
        await emailService.SendVerificationEmailAsync(email,
            $"{firstName} {lastName}".Trim(), verifyLink);
    }

    public async Task VerifyEmailAsync(string rawToken)
    {
        var appUserId = await tokenRepo.ValidateEmailVerificationTokenAsync(rawToken);

        if (appUserId is null)
            throw new UnauthorizedAccessException("Verification link is invalid or has expired.");

        await tokenRepo.MarkEmailVerificationTokenUsedAsync(rawToken);
        await credentialRepo.ActivateByEmailVerificationAsync(appUserId.Value);
    }

    public async Task ResendVerificationAsync(string email)
    {
        var (credential, appUser) = await credentialRepo.FindByEmailAsync(email);

        // Silent return for unknown email, already-active accounts, or deleted accounts (no enumeration).
        if (credential is null || appUser is null || credential.Active || appUser.DeletedAt.HasValue)
            return;

        // Invalidate all existing pending tokens before issuing a new one.
        await tokenRepo.InvalidateEmailVerificationTokensAsync(appUser.Id);

        var rawToken  = tokenService.GenerateOpaqueToken();
        var expiresAt = DateTime.UtcNow.Add(options.VerificationTokenLifetime);
        await tokenRepo.StoreEmailVerificationTokenAsync(appUser.Id, rawToken, expiresAt);

        var verifyLink = $"{options.AppBaseUrl}/verify-email?token={rawToken}";
        await emailService.SendVerificationEmailAsync(credential.Email,
            $"{appUser.FirstName} {appUser.LastName}".Trim(), verifyLink);
    }

    private async Task<TokenPair> IssueTokenPairAsync(AppUser appUser,
        string? ipAddress, string? userAgent, Guid? impersonatedBy = null)
    {
        var platformStaff = await platformStaffRepo.FindByAppUserIdAsync(appUser.Id);
        var permissions   = await permissionRepo.GetKeysByRoleAsync(appUser.Role);
        var accessToken   = tokenService.GenerateAccessToken(
            appUser,
            idAppUserContext: appUser.IdAppUserContext,
            platformStaff:   platformStaff,
            impersonatedBy:  impersonatedBy,
            permissions:     permissions);
        var rawRefresh    = tokenService.GenerateOpaqueToken();
        var refreshHash   = tokenService.HashToken(rawRefresh);
        var refreshExpiry = DateTime.UtcNow.Add(options.RefreshTokenLifetime);

        await tokenRepo.StoreRefreshTokenAsync(
            appUser.Id, appUser.OrgId, refreshHash, refreshExpiry, ipAddress, userAgent);

        return new TokenPair
        {
            AccessToken           = accessToken,
            RefreshToken          = rawRefresh,
            AccessTokenExpiresAt  = DateTime.UtcNow.Add(options.AccessTokenLifetime),
            RefreshTokenExpiresAt = refreshExpiry
        };
    }
}

public class AuthOptions
{
    public TimeSpan AccessTokenLifetime        { get; set; } = TimeSpan.FromMinutes(15);
    public TimeSpan RefreshTokenLifetime       { get; set; } = TimeSpan.FromDays(30);
    public TimeSpan ImpersonateTokenLifetime   { get; set; } = TimeSpan.FromHours(24);
    public TimeSpan PasswordResetTokenLifetime { get; set; } = TimeSpan.FromHours(1);
    public TimeSpan InviteTokenLifetime        { get; set; } = TimeSpan.FromDays(7);
    public TimeSpan VerificationTokenLifetime  { get; set; } = TimeSpan.FromHours(24);
    public string   AppBaseUrl                 { get; set; } = "http://localhost:5000";
}
