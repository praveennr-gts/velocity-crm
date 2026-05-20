namespace VelocityCRM.Core.Entities;

public class Agent
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public string? ExternalId { get; set; }
    public string FirstName { get; set; } = "";
    public string LastName { get; set; } = "";
    public string Email { get; set; } = "";
    public int RecordType { get; set; } = 2;   // 2=agent 3=admin/broker 4=virtual
    public bool CrmEnabled { get; set; }
    public bool AuthorizeLoginAs { get; set; }
    public string? RoleName { get; set; }
    public int? RoleId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? DeletedAt { get; set; }
}
