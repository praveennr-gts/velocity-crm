namespace VelocityCRM.Core.Auth;

public class PlatformStaff
{
    public Guid   Id             { get; set; }
    public Guid   AppUserId      { get; set; }
    public string PlatformRole   { get; set; } = "";  // mls_coordinator | platform_admin
    public bool   CanImpersonate { get; set; }
}
