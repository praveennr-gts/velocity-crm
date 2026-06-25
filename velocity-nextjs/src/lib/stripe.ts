import {
	loadStripe, type Stripe 
} from "@stripe/stripe-js";

const stripeKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

if (!stripeKey && typeof window !== "undefined") {
	// eslint-disable-next-line no-console
	console.warn("[stripe] NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set — Stripe features are disabled.");
}

// Guard the module-level init: loadStripe() throws synchronously when the key is
// not a string, which white-screens any page that transitively imports this module.
// Only initialize when a key is present; otherwise expose a resolved-null promise
// (which <Elements stripe={...}> handles gracefully).
export const stripePromise: Promise<Stripe | null> = stripeKey
	? loadStripe(stripeKey)
	: Promise.resolve(null);
