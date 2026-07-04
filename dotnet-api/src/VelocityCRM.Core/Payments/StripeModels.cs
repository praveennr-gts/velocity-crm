namespace VelocityCRM.Core.Payments;

// ── Requests ────────────────────────────────────────────────────────────────────

public record CreateSubscriptionRequest(
    string PriceId,
    string SuccessUrl,
    string CancelUrl,
    string? PromoCode = null);

public record CreateSetupIntentRequest(
    string? ReturnUrl = null);

public record SavePaymentMethodRequest(
    string PaymentMethodId);

public record ProductCheckoutRequest(
    string PriceId,
    string SuccessUrl,
    string CancelUrl,
    int    Quantity  = 1,
    string? PromoCode = null);

// ── Responses ───────────────────────────────────────────────────────────────────

public record StripeCheckoutSession(
    string SessionId,
    string Url);

public record StripeSetupIntentResult(
    string ClientSecret,
    string SetupIntentId);

public record StripeSubscriptionInfo(
    string   SubscriptionId,
    string   Status,
    string?  PriceId,
    long?    CurrentPeriodEnd,
    bool     CancelAtPeriodEnd);

public record StripeCardInfo(
    string? Brand,
    string? Last4,
    long?   ExpMonth,
    long?   ExpYear,
    string? PaymentMethodId);

public record StripePromoResult(
    bool    Valid,
    string? CouponId,
    string? Name,
    decimal? PercentOff,
    long?   AmountOff,
    string? Currency);

// ── Phase 2 — Subscription creation requests / results ──────────────────────

public record CreateAgentSubscriptionRequest(
    bool    IsAnnual          = false,
    string  IdAgent           = "",
    bool    AddSslCertificate = false,
    string? PromoCode         = null);

public record CreateBrokerSubscriptionRequest(
    string? PromoCode = null);

public record CreatePropertySubscriptionRequest(
    bool    IsAnnual          = false,
    string  IdListing         = "",
    bool    AddCustomDomain   = false,
    bool    AddSslCertificate = false,
    string? PromoCode         = null);

public record SubscriptionCreateResult(
    bool    Status,
    string? SubscriptionId,
    string? PaymentIntentClientSecret,
    bool    AlreadyExists = false,
    string? Message       = null);

// ── Phase 3 — Payment confirmation + lifecycle ───────────────────────────────

public record PaymentIntentStatusUpdateRequest(
    string  SubscriptionId,
    string? IdAgent   = null,
    string? IdListing = null);

public record PaymentIntentStatusUpdateResult(
    bool    Status,
    string  SubscriptionStatus,
    string? Message = null);

public record BrokerAgentWebsiteRequest(
    string BrokerSubscriptionId,
    string IdAgent,
    bool   IsAnnual = false);

// Payment type IDs — mirror Configuration_PaymentTypes.IdPaymentType
public static class PaymentType
{
    public const int Free                             = 1;
    public const int MonthlyAgentWebsite              = 2;
    public const int FullVelocity                     = 4;
    public const int MonthlyPropertyWebsite           = 5;
    public const int AnnualPropertyWebsite            = 6;
    public const int AgentWebsiteCustomDomain         = 7;
    public const int PropertyWebsiteSSLCertificate    = 8;
    public const int AnnualAgentWebsite               = 9;
    public const int PropertyWebsiteCustomDomain      = 10;
    public const int AgentWebsiteSSLCertificate       = 11;
    public const int MonthlyBrokerWebsite             = 12;
    public const int BrokerWebsiteAgent               = 13;
    public const int BrokerWebsiteMLS                 = 14;
    public const int MonthlyBrokerAgentWebsite        = 15;
    public const int AnnualBrokerAgentWebsite         = 16;
    public const int BrokerAgentWebsiteSSLCertificate = 17;
}
