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

// ── Stripe event log (legacy MSSQL) ─────────────────────────────────────────────

public record StripeEventLog(
    int      IdAppUser,
    int      IdPaymentType,
    string?  EventIdentifier,
    int      ProcessStatus = 0);

// Payment type constants (mirror legacy StripePaymentsHandler IdPaymentType values)
public static class PaymentType
{
    public const int BrokerWebsite = 1;
    public const int AgentWebsite  = 2;
}
