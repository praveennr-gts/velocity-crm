using Dapper;
using Microsoft.Extensions.Configuration;
using Stripe;
using Stripe.Checkout;
using VelocityCRM.Core.Payments;
using VelocityCRM.Data.Common;

namespace VelocityCRM.Data.Payments;

// Only assembly that references Stripe.net.
// All other code depends solely on IStripeService.
public class StripeService(
    IConfiguration    config,
    DbConnectionFactory pgDb) : IStripeService
{
    private readonly string _secretKey     = config["Stripe:SecretKey"]     ?? throw new InvalidOperationException("Stripe:SecretKey is required");
    private readonly string _webhookSecret = config["Stripe:WebhookSecret"] ?? "";

    private StripeClient Client() => new(_secretKey);

    // ── Stripe customer (get or create, persisted in app_user.stripe_customer_id) ─

    private async Task<string> GetOrCreateCustomerIdAsync(int idAppUser)
    {
        using var conn = pgDb.Create();

        var existing = await conn.QueryFirstOrDefaultAsync<string?>(
            """SELECT stripe_customer_id FROM public.app_user WHERE id_app_user = @idAppUser""",
            new { idAppUser });

        if (!string.IsNullOrEmpty(existing))
            return existing;

        var created = await new CustomerService(Client()).CreateAsync(new CustomerCreateOptions
        {
            Metadata = new Dictionary<string, string> { ["id_app_user"] = idAppUser.ToString() }
        });

        await conn.ExecuteAsync(
            """UPDATE public.app_user SET stripe_customer_id = @customerId WHERE id_app_user = @idAppUser""",
            new { customerId = created.Id, idAppUser });

        return created.Id;
    }

    // ── Checkout sessions ─────────────────────────────────────────────────────

    public async Task<Core.Payments.StripeCheckoutSession> CreateCheckoutSessionAsync(
        int idAppUser, int paymentType, CreateSubscriptionRequest req)
    {
        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        var options = new SessionCreateOptions
        {
            Customer            = customerId,
            Mode                = "subscription",
            LineItems           = [new SessionLineItemOptions { Price = req.PriceId, Quantity = 1 }],
            SuccessUrl          = req.SuccessUrl,
            CancelUrl           = req.CancelUrl,
            AllowPromotionCodes = req.PromoCode is null,
            Discounts           = req.PromoCode is not null
                ? [new SessionDiscountOptions { PromotionCode = req.PromoCode }]
                : null,
            Metadata            = new Dictionary<string, string>
            {
                ["id_app_user"]  = idAppUser.ToString(),
                ["payment_type"] = paymentType.ToString()
            }
        };

        var session = await new SessionService(client).CreateAsync(options);

        await LogPaymentAsync(idAppUser, paymentType, stripeSessionId: session.Id, paymentStatus: "incomplete");

        return new Core.Payments.StripeCheckoutSession(session.Id, session.Url!);
    }

    public async Task<Core.Payments.StripeCheckoutSession> CreateProductCheckoutAsync(
        int idAppUser, ProductCheckoutRequest req)
    {
        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        var options = new SessionCreateOptions
        {
            Customer   = customerId,
            Mode       = "payment",
            LineItems  = [new SessionLineItemOptions { Price = req.PriceId, Quantity = req.Quantity }],
            SuccessUrl = req.SuccessUrl,
            CancelUrl  = req.CancelUrl,
            Discounts  = req.PromoCode is not null
                ? [new SessionDiscountOptions { PromotionCode = req.PromoCode }]
                : null
        };

        var session = await new SessionService(client).CreateAsync(options);
        return new Core.Payments.StripeCheckoutSession(session.Id, session.Url!);
    }

    // ── Setup intent ──────────────────────────────────────────────────────────

    public async Task<StripeSetupIntentResult> CreateSetupIntentAsync(int idAppUser)
    {
        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        var intent = await new SetupIntentService(client).CreateAsync(new SetupIntentCreateOptions
        {
            Customer           = customerId,
            PaymentMethodTypes = ["card"]
        });

        return new StripeSetupIntentResult(intent.ClientSecret!, intent.Id);
    }

    // ── Payment methods ───────────────────────────────────────────────────────

    public async Task<StripeCardInfo?> GetCardInfoAsync(int idAppUser)
    {
        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        var customer = await new CustomerService(client).GetAsync(customerId,
            new CustomerGetOptions { Expand = ["default_source", "invoice_settings.default_payment_method"] });

        var pmId = customer.InvoiceSettings?.DefaultPaymentMethodId;
        if (pmId is null) return null;

        var pm = await new PaymentMethodService(client).GetAsync(pmId);
        return new StripeCardInfo(
            pm.Card?.Brand,
            pm.Card?.Last4,
            pm.Card?.ExpMonth,
            pm.Card?.ExpYear,
            pm.Id);
    }

    public async Task<bool> PaymentMethodAvailableAsync(int idAppUser)
    {
        var info = await GetCardInfoAsync(idAppUser);
        return info is not null;
    }

    public async Task SaveDefaultPaymentMethodAsync(int idAppUser, string paymentMethodId)
    {
        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        await new PaymentMethodService(client).AttachAsync(paymentMethodId,
            new PaymentMethodAttachOptions { Customer = customerId });

        await new CustomerService(client).UpdateAsync(customerId, new CustomerUpdateOptions
        {
            InvoiceSettings = new CustomerInvoiceSettingsOptions
            {
                DefaultPaymentMethod = paymentMethodId
            }
        });

        using var conn = pgDb.Create();
        await conn.ExecuteAsync(
            """UPDATE public.app_user SET stripe_default_payment_method_id = @paymentMethodId WHERE id_app_user = @idAppUser""",
            new { paymentMethodId, idAppUser });
    }

    // ── Subscriptions ─────────────────────────────────────────────────────────

    public async Task<IEnumerable<StripeSubscriptionInfo>> GetActiveSubscriptionsAsync(int idAppUser)
    {
        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        var list = await new SubscriptionService(client).ListAsync(new SubscriptionListOptions
        {
            Customer = customerId,
            Status   = "active"
        });

        return list.Data.Select(s => new StripeSubscriptionInfo(
            s.Id,
            s.Status,
            s.Items.Data.FirstOrDefault()?.Price?.Id,
            ((DateTimeOffset)s.CurrentPeriodEnd).ToUnixTimeSeconds(),
            s.CancelAtPeriodEnd));
    }

    public async Task CancelSubscriptionAsync(int idAppUser, string subscriptionId)
    {
        var client = Client();
        await new SubscriptionService(client).CancelAsync(subscriptionId);
        await LogPaymentAsync(idAppUser, PaymentType.MonthlyBrokerWebsite,
            subscriptionId: subscriptionId, paymentStatus: "canceled");
    }

    public async Task ActivateSubscriptionAsync(int idAppUser, string subscriptionId)
    {
        var client = Client();
        await new SubscriptionService(client).UpdateAsync(subscriptionId,
            new SubscriptionUpdateOptions { CancelAtPeriodEnd = false });
        await LogPaymentAsync(idAppUser, PaymentType.MonthlyAgentWebsite,
            subscriptionId: subscriptionId, paymentStatus: "paid");
    }

    public async Task DeactivateSubscriptionAsync(int idAppUser, string subscriptionId)
    {
        var client = Client();
        await new SubscriptionService(client).UpdateAsync(subscriptionId,
            new SubscriptionUpdateOptions { CancelAtPeriodEnd = true });
        await LogPaymentAsync(idAppUser, PaymentType.MonthlyAgentWebsite,
            subscriptionId: subscriptionId, paymentStatus: "incomplete");
    }

    // ── Phase 2 — Subscription creation ──────────────────────────────────────

    private async Task<string?> GetPriceIdAsync(int paymentTypeId)
    {
        using var conn = pgDb.Create();
        return await conn.QueryFirstOrDefaultAsync<string?>(
            "SELECT stripe_price_id FROM stripe.payment_types WHERE id = @paymentTypeId",
            new { paymentTypeId });
    }

    private async Task<string?> GetActiveBrokerSubscriptionIdAsync(int idAppUser)
    {
        using var conn = pgDb.Create();
        return await conn.QueryFirstOrDefaultAsync<string?>(
            """
            SELECT subscription_id
            FROM   stripe.payment_logs
            WHERE  id_app_user      = @idAppUser
               AND payment_type_id  = @typeId
               AND payment_status   = 'paid'
               AND subscription_id IS NOT NULL
            ORDER BY created_at DESC
            LIMIT 1
            """,
            new { idAppUser, typeId = PaymentType.MonthlyBrokerWebsite });
    }

    public async Task<SubscriptionCreateResult> CreateAgentWebsiteSubscriptionAsync(
        int idAppUser, CreateAgentSubscriptionRequest req)
    {
        var planTypeId = req.IsAnnual ? PaymentType.AnnualAgentWebsite : PaymentType.MonthlyAgentWebsite;
        var planPriceId = await GetPriceIdAsync(planTypeId)
            ?? throw new InvalidOperationException($"No Stripe price configured for payment type {planTypeId}.");

        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        var items = new List<SubscriptionItemOptions>
        {
            new() { Price = planPriceId }
        };

        if (req.AddSslCertificate)
        {
            var sslPriceId = await GetPriceIdAsync(PaymentType.AgentWebsiteSSLCertificate);
            if (sslPriceId is not null)
                items.Add(new SubscriptionItemOptions { Price = sslPriceId });
        }

        var options = new SubscriptionCreateOptions
        {
            Customer        = customerId,
            Items           = items,
            PaymentBehavior = "default_incomplete",
            PaymentSettings = new SubscriptionPaymentSettingsOptions
            {
                SaveDefaultPaymentMethod = "on_subscription"
            },
            Expand   = ["latest_invoice.payment_intent"],
            Discounts = req.PromoCode is not null
                ? [new SubscriptionDiscountOptions { PromotionCode = req.PromoCode }]
                : null,
            Metadata = new Dictionary<string, string>
            {
                ["id_app_user"]      = idAppUser.ToString(),
                ["payment_type"]     = planTypeId.ToString(),
                ["id_agent"]         = req.IdAgent
            }
        };

        var subscription = await new SubscriptionService(client).CreateAsync(options);
        var clientSecret = subscription.LatestInvoice?.PaymentIntent?.ClientSecret;

        await LogPaymentAsync(idAppUser, planTypeId,
            subscriptionId: subscription.Id,
            paymentStatus:  "incomplete",
            idAgent:        req.IdAgent.Length > 0 ? req.IdAgent : null,
            stripePriceId:  planPriceId);

        return new SubscriptionCreateResult(
            Status:                    true,
            SubscriptionId:            subscription.Id,
            PaymentIntentClientSecret: clientSecret);
    }

    public async Task<SubscriptionCreateResult> CreateBrokerWebsiteSubscriptionAsync(
        int idAppUser, CreateBrokerSubscriptionRequest req)
    {
        var existingSubId = await GetActiveBrokerSubscriptionIdAsync(idAppUser);
        if (existingSubId is not null)
            return new SubscriptionCreateResult(
                Status:                    true,
                SubscriptionId:            existingSubId,
                PaymentIntentClientSecret: null,
                AlreadyExists:             true,
                Message:                   "Active broker subscription already exists.");

        var priceId = await GetPriceIdAsync(PaymentType.MonthlyBrokerWebsite)
            ?? throw new InvalidOperationException("No Stripe price configured for MonthlyBrokerWebsite.");

        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        // Bill on the 1st of next month — anchors the billing cycle for all agent add-ons
        var now              = DateTime.UtcNow;
        var firstOfNextMonth = new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc).AddMonths(1);

        var options = new SubscriptionCreateOptions
        {
            Customer           = customerId,
            Items              = [new SubscriptionItemOptions { Price = priceId }],
            PaymentBehavior    = "default_incomplete",
            PaymentSettings    = new SubscriptionPaymentSettingsOptions
            {
                SaveDefaultPaymentMethod = "on_subscription"
            },
            BillingCycleAnchor = firstOfNextMonth,
            ProrationBehavior  = "none",
            Expand             = ["latest_invoice.payment_intent"],
            Discounts          = req.PromoCode is not null
                ? [new SubscriptionDiscountOptions { PromotionCode = req.PromoCode }]
                : null,
            Metadata           = new Dictionary<string, string>
            {
                ["id_app_user"]  = idAppUser.ToString(),
                ["payment_type"] = PaymentType.MonthlyBrokerWebsite.ToString()
            }
        };

        var subscription = await new SubscriptionService(client).CreateAsync(options);
        var clientSecret = subscription.LatestInvoice?.PaymentIntent?.ClientSecret;

        await LogPaymentAsync(idAppUser, PaymentType.MonthlyBrokerWebsite,
            subscriptionId: subscription.Id,
            paymentStatus:  "incomplete",
            stripePriceId:  priceId);

        return new SubscriptionCreateResult(
            Status:                    true,
            SubscriptionId:            subscription.Id,
            PaymentIntentClientSecret: clientSecret);
    }

    public async Task<SubscriptionCreateResult> CreatePropertyWebsiteSubscriptionAsync(
        int idAppUser, CreatePropertySubscriptionRequest req)
    {
        var planTypeId = req.IsAnnual ? PaymentType.AnnualPropertyWebsite : PaymentType.MonthlyPropertyWebsite;
        var planPriceId = await GetPriceIdAsync(planTypeId)
            ?? throw new InvalidOperationException($"No Stripe price configured for payment type {planTypeId}.");

        var customerId = await GetOrCreateCustomerIdAsync(idAppUser);
        var client     = Client();

        var items = new List<SubscriptionItemOptions>
        {
            new() { Price = planPriceId }
        };

        if (req.AddCustomDomain)
        {
            var domainPriceId = await GetPriceIdAsync(PaymentType.PropertyWebsiteCustomDomain);
            if (domainPriceId is not null)
                items.Add(new SubscriptionItemOptions { Price = domainPriceId });
        }

        if (req.AddSslCertificate)
        {
            var sslPriceId = await GetPriceIdAsync(PaymentType.PropertyWebsiteSSLCertificate);
            if (sslPriceId is not null)
                items.Add(new SubscriptionItemOptions { Price = sslPriceId });
        }

        var options = new SubscriptionCreateOptions
        {
            Customer        = customerId,
            Items           = items,
            PaymentBehavior = "default_incomplete",
            PaymentSettings = new SubscriptionPaymentSettingsOptions
            {
                SaveDefaultPaymentMethod = "on_subscription"
            },
            Expand    = ["latest_invoice.payment_intent"],
            Discounts = req.PromoCode is not null
                ? [new SubscriptionDiscountOptions { PromotionCode = req.PromoCode }]
                : null,
            Metadata  = new Dictionary<string, string>
            {
                ["id_app_user"]  = idAppUser.ToString(),
                ["payment_type"] = planTypeId.ToString(),
                ["id_listing"]   = req.IdListing
            }
        };

        var subscription = await new SubscriptionService(client).CreateAsync(options);
        var clientSecret = subscription.LatestInvoice?.PaymentIntent?.ClientSecret;

        await LogPaymentAsync(idAppUser, planTypeId,
            subscriptionId: subscription.Id,
            paymentStatus:  "incomplete",
            idListing:      req.IdListing.Length > 0 ? req.IdListing : null,
            stripePriceId:  planPriceId);

        return new SubscriptionCreateResult(
            Status:                    true,
            SubscriptionId:            subscription.Id,
            PaymentIntentClientSecret: clientSecret);
    }

    // ── Promo codes ───────────────────────────────────────────────────────────

    public async Task<StripePromoResult> CheckPromocodeAsync(string promoCode)
    {
        var client = Client();

        var promos = await new PromotionCodeService(client).ListAsync(new PromotionCodeListOptions
        {
            Code   = promoCode,
            Active = true
        });

        var promo = promos.Data.FirstOrDefault();
        if (promo is null)
            return new StripePromoResult(false, null, null, null, null, null);

        return new StripePromoResult(
            true,
            promo.Coupon?.Id,
            promo.Coupon?.Name,
            (decimal?)promo.Coupon?.PercentOff,
            promo.Coupon?.AmountOff,
            promo.Coupon?.Currency);
    }

    // ── Event logging (PostgreSQL) ────────────────────────────────────────────

    private async Task LogPaymentAsync(
        int     idAppUser,
        int     paymentTypeId,
        string? stripeSessionId = null,
        string? subscriptionId  = null,
        string? paymentStatus   = null,
        string? idListing       = null,
        string? idAgent         = null,
        string? stripePriceId   = null)
    {
        try
        {
            using var conn = pgDb.Create();
            await conn.ExecuteAsync("""
                INSERT INTO stripe.payment_logs
                    (id_app_user, payment_type_id, stripe_session_id, subscription_id,
                     payment_status, id_listing, id_agent, stripe_price_id)
                VALUES
                    (@idAppUser, @paymentTypeId, @stripeSessionId, @subscriptionId,
                     @paymentStatus, @idListing, @idAgent, @stripePriceId)
                """,
                new { idAppUser, paymentTypeId, stripeSessionId, subscriptionId,
                      paymentStatus, idListing, idAgent, stripePriceId });
        }
        catch
        {
            // Logging failures must not surface to the caller
        }
    }
}
