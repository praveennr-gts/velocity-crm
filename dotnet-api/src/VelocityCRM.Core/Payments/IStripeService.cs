namespace VelocityCRM.Core.Payments;

// All Stripe API interactions go through this interface.
// Concrete implementation lives in VelocityCRM.Data/Payments/StripeService.cs
// and is the only assembly that depends on Stripe.net.
public interface IStripeService
{
    // ── Checkout sessions ────────────────────────────────────────────────────
    Task<StripeCheckoutSession> CreateCheckoutSessionAsync(int idAppUser, int paymentType, CreateSubscriptionRequest req);
    Task<StripeCheckoutSession> CreateProductCheckoutAsync(int idAppUser, ProductCheckoutRequest req);

    // ── Setup intents (add / update payment method) ──────────────────────────
    Task<StripeSetupIntentResult> CreateSetupIntentAsync(int idAppUser);

    // ── Payment methods ──────────────────────────────────────────────────────
    Task<StripeCardInfo?>   GetCardInfoAsync(int idAppUser);
    Task<bool>              PaymentMethodAvailableAsync(int idAppUser);
    Task                    SaveDefaultPaymentMethodAsync(int idAppUser, string paymentMethodId);

    // ── Subscriptions ────────────────────────────────────────────────────────
    Task<IEnumerable<StripeSubscriptionInfo>> GetActiveSubscriptionsAsync(int idAppUser);
    Task                                      CancelSubscriptionAsync(int idAppUser, string subscriptionId);
    Task                                      ActivateSubscriptionAsync(int idAppUser, string subscriptionId);
    Task                                      DeactivateSubscriptionAsync(int idAppUser, string subscriptionId);

    // ── Phase 2 — Subscription creation ─────────────────────────────────────
    Task<SubscriptionCreateResult> CreateAgentWebsiteSubscriptionAsync(int idAppUser, CreateAgentSubscriptionRequest req);
    Task<SubscriptionCreateResult> CreateBrokerWebsiteSubscriptionAsync(int idAppUser, CreateBrokerSubscriptionRequest req);
    Task<SubscriptionCreateResult> CreatePropertyWebsiteSubscriptionAsync(int idAppUser, CreatePropertySubscriptionRequest req);

    // ── Phase 3 — Payment confirmation + lifecycle ───────────────────────────
    Task<PaymentIntentStatusUpdateResult> UpdatePaymentIntentStatusAsync(int idAppUser, PaymentIntentStatusUpdateRequest req);
    Task SmartCancelSubscriptionAsync(int idAppUser, string subscriptionId, string? idListing, string? idAgent);
    Task<SubscriptionCreateResult> ActivateBrokerAgentWebsiteAsync(int idAppUser, BrokerAgentWebsiteRequest req);
    Task DeactivateBrokerAgentWebsiteAsync(int idAppUser, string brokerSubscriptionId, string idAgent);

    // ── Phase 5 — FE support ─────────────────────────────────────────────────
    Task<string?> GetActiveBrokerSubscriptionIdAsync(int idAppUser);
    Task<IEnumerable<object>> GetPaymentTypesAsync();

    // ── Phase 4 — Webhook ────────────────────────────────────────────────────
    Task HandleWebhookEventAsync(string json, string stripeSignature);

    // ── Promo codes ──────────────────────────────────────────────────────────
    Task<StripePromoResult> CheckPromocodeAsync(string promoCode);
}
