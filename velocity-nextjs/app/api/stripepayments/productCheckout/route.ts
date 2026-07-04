import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
	try {
		const session = await getSession();
		const token = (session?.user as any)?.token as string | undefined;
		if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

		const endpoint = process.env.VELOCITY_API_ENDPOINT;
		const authHeaders = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

		// Check if user has a saved payment method
		const pmRes  = await fetch(`${endpoint}/api/stripe/payment-method`, { headers: authHeaders, cache: "no-store" });
		const pmData = await pmRes.json();
		const hasPaymentMethod = pmData?.data?.Available === true;

		let setupItentClientSecret: string | null = null;
		if (!hasPaymentMethod) {
			// No payment method — create a setup intent so Stripe.js can collect card details
			const siRes  = await fetch(`${endpoint}/api/stripe/setup-intent`, { method: "POST", headers: authHeaders, body: "{}" });
			const siData = await siRes.json();
			setupItentClientSecret = siData?.data?.ClientSecret ?? null;
		}

		return NextResponse.json({
			data: {
				Status: true,
				Data: { setupItentClientSecret, displayItems: [], total: 0 }
			}
		});
	} catch (error) {
		console.error("stripepayments/productCheckout error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
