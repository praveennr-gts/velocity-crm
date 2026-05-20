namespace VelocityCRM.Core.Entities;

public class Credential
{
    public Guid Id { get; set; }
    public Guid AgentId { get; set; }
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public bool EmailVerified { get; set; }
    public bool Active { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
