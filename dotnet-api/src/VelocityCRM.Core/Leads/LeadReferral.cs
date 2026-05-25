namespace VelocityCRM.Core.Leads;

public class LeadReferral
{
    public Guid Id { get; set; }
    public Guid OrgId { get; set; }
    public Guid? LeadId { get; set; }
    public Guid? AgentId { get; set; }
    public int? ReferralType { get; set; }
    public Guid? ReferralSourceId { get; set; }
    public string? ReferralSource { get; set; }
    public string? ReferringAgent { get; set; }
    public string? ReceivingBroker { get; set; }
    public string? BrokerContact { get; set; }
    public string? BrokerPhone { get; set; }
    public string? ClientName { get; set; }
    public string? ClientPhone { get; set; }
    public string? Service { get; set; }
    public Guid? CategoryId { get; set; }
    public string? PropertyAddress { get; set; }
    public decimal? ContractPrice { get; set; }
    public decimal? SalePrice { get; set; }
    public decimal? AgentFee { get; set; }
    public decimal? ReferralDueOut { get; set; }
    public decimal? ActionCommission { get; set; }
    public decimal? ReferralReceived { get; set; }
    public decimal? ReferralPaidOut { get; set; }
    public decimal? PaidToCartus { get; set; }
    public decimal? PaidToAgent { get; set; }
    public DateOnly? ReferralDate { get; set; }
    public DateOnly? FollowUpDate { get; set; }
    public DateOnly? ClosingDate { get; set; }
    public DateOnly? CheckMailedDate { get; set; }
    public string? Status { get; set; }
    public Guid? ReferralStatusId { get; set; }
    public bool? IsRegistered { get; set; }
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
