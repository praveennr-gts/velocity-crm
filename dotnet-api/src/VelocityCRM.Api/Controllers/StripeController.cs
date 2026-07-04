using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Stripe;
using VelocityCRM.Core.Payments;

namespace VelocityCRM.Api.Controllers;

[ApiController]
[Route("api/stripe")]
[Authorize]
[Produces("application/json")]
public class StripeController(IStripeService stripe) : ControllerBase
{
    private int? IdAppUser =>
        int.TryParse(User.FindFirst("id_app_user")?.Value, out var i) && i > 0 ? i : null;

    private IActionResult MissingUser() =>
        Unauthorized(new { status = false, message = "Missing or invalid id_app_user claim." });

    // ── POST /api/stripe/broker-subscription ──────────────────────────────────

    [HttpPost("broker-subscription")]
    public async Task<IActionResult> CreateBrokerSubscription([FromBody] CreateSubscriptionRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        var session = await stripe.CreateCheckoutSessionAsync(id, PaymentType.MonthlyBrokerWebsite, req);
        return Ok(new { status = true, data = session });
    }

    // ── POST /api/stripe/agent-subscription ───────────────────────────────────

    [HttpPost("agent-subscription")]
    public async Task<IActionResult> CreateAgentSubscription([FromBody] CreateSubscriptionRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        var session = await stripe.CreateCheckoutSessionAsync(id, PaymentType.MonthlyAgentWebsite, req);
        return Ok(new { status = true, data = session });
    }

    // ── PUT /api/stripe/agent-subscription/{subscriptionId}/activate ──────────

    [HttpPut("agent-subscription/{subscriptionId}/activate")]
    public async Task<IActionResult> ActivateAgentSubscription(string subscriptionId)
    {
        if (IdAppUser is not { } id) return MissingUser();
        await stripe.ActivateSubscriptionAsync(id, subscriptionId);
        return Ok(new { status = true });
    }

    // ── PUT /api/stripe/agent-subscription/{subscriptionId}/deactivate ─────────

    [HttpPut("agent-subscription/{subscriptionId}/deactivate")]
    public async Task<IActionResult> DeactivateAgentSubscription(string subscriptionId)
    {
        if (IdAppUser is not { } id) return MissingUser();
        await stripe.DeactivateSubscriptionAsync(id, subscriptionId);
        return Ok(new { status = true });
    }

    // ── POST /api/stripe/subscriptions/agent ─────────────────────────────────

    [HttpPost("subscriptions/agent")]
    public async Task<IActionResult> CreateAgentWebsiteSubscription([FromBody] CreateAgentSubscriptionRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        var result = await stripe.CreateAgentWebsiteSubscriptionAsync(id, req);
        return result.Status
            ? Ok(new { status = true, data = result })
            : BadRequest(new { status = false, message = result.Message });
    }

    // ── POST /api/stripe/subscriptions/broker ─────────────────────────────────

    [HttpPost("subscriptions/broker")]
    public async Task<IActionResult> CreateBrokerWebsiteSubscription([FromBody] CreateBrokerSubscriptionRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        var result = await stripe.CreateBrokerWebsiteSubscriptionAsync(id, req);
        return result.Status
            ? Ok(new { status = true, data = result })
            : BadRequest(new { status = false, message = result.Message });
    }

    // ── POST /api/stripe/subscriptions/property ───────────────────────────────

    [HttpPost("subscriptions/property")]
    public async Task<IActionResult> CreatePropertyWebsiteSubscription([FromBody] CreatePropertySubscriptionRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        var result = await stripe.CreatePropertyWebsiteSubscriptionAsync(id, req);
        return result.Status
            ? Ok(new { status = true, data = result })
            : BadRequest(new { status = false, message = result.Message });
    }

    // ── GET /api/stripe/subscriptions/broker ──────────────────────────────────

    [HttpGet("subscriptions/broker")]
    public async Task<IActionResult> GetActiveBrokerSubscription()
    {
        if (IdAppUser is not { } id) return MissingUser();
        var subId = await stripe.GetActiveBrokerSubscriptionIdAsync(id);
        return Ok(new { status = true, subscriptionId = subId });
    }

    // ── GET /api/stripe/payment-types ─────────────────────────────────────────

    [HttpGet("payment-types")]
    public async Task<IActionResult> GetPaymentTypes()
    {
        var types = await stripe.GetPaymentTypesAsync();
        return Ok(new { status = true, data = types });
    }

    // ── POST /api/stripe/webhook ──────────────────────────────────────────────
    // Stripe sends raw JSON; must read body before ASP.NET deserializer consumes it.
    // [AllowAnonymous] bypasses JWT guard — signature verification replaces it.

    [HttpPost("webhook")]
    [AllowAnonymous]
    [Consumes("application/json")]
    public async Task<IActionResult> Webhook()
    {
        var json      = await new System.IO.StreamReader(Request.Body).ReadToEndAsync();
        var sigHeader = Request.Headers["Stripe-Signature"].FirstOrDefault() ?? string.Empty;

        try
        {
            await stripe.HandleWebhookEventAsync(json, sigHeader);
            return Ok();
        }
        catch (StripeException)
        {
            return BadRequest();
        }
    }

    // ── GET /api/stripe/order-success ─────────────────────────────────────────

    [HttpGet("order-success")]
    public IActionResult OrderSuccess([FromQuery] string? session_id)
        => Ok(new { status = true, sessionId = session_id, message = "Payment completed." });

    // ── GET /api/stripe/order-cancel ──────────────────────────────────────────

    [HttpGet("order-cancel")]
    public IActionResult OrderCancel([FromQuery] string? session_id)
        => Ok(new { status = false, sessionId = session_id, message = "Payment cancelled." });

    // ── POST /api/stripe/payment-intent/status-update ────────────────────────

    [HttpPost("payment-intent/status-update")]
    public async Task<IActionResult> PaymentIntentStatusUpdate([FromBody] PaymentIntentStatusUpdateRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        var result = await stripe.UpdatePaymentIntentStatusAsync(id, req);
        return result.Status
            ? Ok(new { status = true, data = result })
            : BadRequest(new { status = false, message = result.Message, subscriptionStatus = result.SubscriptionStatus });
    }

    // ── DELETE /api/stripe/subscriptions/{subscriptionId} ─────────────────────

    [HttpDelete("subscriptions/{subscriptionId}")]
    public async Task<IActionResult> CancelSubscription(
        string subscriptionId,
        [FromQuery] string? idListing = null,
        [FromQuery] string? idAgent   = null)
    {
        if (IdAppUser is not { } id) return MissingUser();
        await stripe.SmartCancelSubscriptionAsync(id, subscriptionId, idListing, idAgent);
        return Ok(new { status = true });
    }

    // ── POST /api/stripe/broker-subscriptions/{subId}/agents/activate ────────

    [HttpPost("broker-subscriptions/{brokerSubscriptionId}/agents/activate")]
    public async Task<IActionResult> ActivateBrokerAgentWebsite(
        string brokerSubscriptionId,
        [FromBody] BrokerAgentWebsiteRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        var result = await stripe.ActivateBrokerAgentWebsiteAsync(id, req with { BrokerSubscriptionId = brokerSubscriptionId });
        return result.Status
            ? Ok(new { status = true, data = result })
            : BadRequest(new { status = false, message = result.Message });
    }

    // ── DELETE /api/stripe/broker-subscriptions/{subId}/agents/{idAgent} ──────

    [HttpDelete("broker-subscriptions/{brokerSubscriptionId}/agents/{idAgent}")]
    public async Task<IActionResult> DeactivateBrokerAgentWebsite(string brokerSubscriptionId, string idAgent)
    {
        if (IdAppUser is not { } id) return MissingUser();
        await stripe.DeactivateBrokerAgentWebsiteAsync(id, brokerSubscriptionId, idAgent);
        return Ok(new { status = true });
    }

    // ── GET /api/stripe/subscriptions ─────────────────────────────────────────

    [HttpGet("subscriptions")]
    public async Task<IActionResult> GetAllActiveSubscriptions()
    {
        if (IdAppUser is not { } id) return MissingUser();
        var subs = await stripe.GetActiveSubscriptionsAsync(id);
        return Ok(new { status = true, data = new { Subscriptions = subs } });
    }

    // ── GET /api/stripe/promo-codes/{code} ────────────────────────────────────

    [HttpGet("promo-codes/{code}")]
    public async Task<IActionResult> CheckPromoCode(string code)
    {
        var result = await stripe.CheckPromocodeAsync(code);
        return Ok(new { status = result.Valid, data = result });
    }

    // ── GET /api/stripe/payment-method ────────────────────────────────────────

    [HttpGet("payment-method")]
    public async Task<IActionResult> CheckPaymentMethod()
    {
        if (IdAppUser is not { } id) return MissingUser();
        var available = await stripe.PaymentMethodAvailableAsync(id);
        return Ok(new { status = true, data = new { Available = available } });
    }

    // ── PUT /api/stripe/payment-method ────────────────────────────────────────

    [HttpPut("payment-method")]
    public async Task<IActionResult> SavePaymentMethod([FromBody] SavePaymentMethodRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        await stripe.SaveDefaultPaymentMethodAsync(id, req.PaymentMethodId);
        return Ok(new { status = true });
    }

    // ── GET /api/stripe/card-info ─────────────────────────────────────────────

    [HttpGet("card-info")]
    public async Task<IActionResult> GetCardInfo()
    {
        if (IdAppUser is not { } id) return MissingUser();
        var card = await stripe.GetCardInfoAsync(id);
        return Ok(new { status = true, data = new { Card = card } });
    }

    // ── POST /api/stripe/setup-intent ─────────────────────────────────────────

    [HttpPost("setup-intent")]
    public async Task<IActionResult> CreateSetupIntent()
    {
        if (IdAppUser is not { } id) return MissingUser();
        var intent = await stripe.CreateSetupIntentAsync(id);
        return Ok(new { status = true, data = intent });
    }

    // ── POST /api/stripe/checkout ─────────────────────────────────────────────

    [HttpPost("checkout")]
    public async Task<IActionResult> ProductCheckout([FromBody] ProductCheckoutRequest req)
    {
        if (IdAppUser is not { } id) return MissingUser();
        var session = await stripe.CreateProductCheckoutAsync(id, req);
        return Ok(new { status = true, data = session });
    }
}
