import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
	try {
		const session = await getSession();
		const token = (session?.user as any)?.token as string | undefined;
		if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

		const body       = await req.json();
		const endpoint   = process.env.VELOCITY_API_ENDPOINT;
		const authHeaders = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

		const isAnnual         = (body.subscriptionPlanType ?? 1) === 2;
		const idAgent          = body.idAgent ?? "";
		const addSslCertificate = body.addSSLCertificate ?? false;

		// Determine if this broker has an active single-invoice subscription
		const brokerRes  = await fetch(`${endpoint}/api/stripe/subscriptions/broker`, { headers: authHeaders, cache: "no-store" });
		const brokerData = await brokerRes.json();
		const brokerSubId: string | null = brokerData?.subscriptionId ?? null;

		let result: any;
		if (brokerSubId) {
			// Add agent website to broker's single-invoice subscription
			const res = await fetch(`${endpoint}/api/stripe/broker-subscriptions/${brokerSubId}/agents/activate`, {
				method:  "POST",
				headers: authHeaders,
				body:    JSON.stringify({ BrokerSubscriptionId: brokerSubId, IdAgent: idAgent, IsAnnual: isAnnual })
			});
			result = await res.json();
		} else {
			// Standalone agent website subscription
			const res = await fetch(`${endpoint}/api/stripe/subscriptions/agent`, {
				method:  "POST",
				headers: authHeaders,
				body:    JSON.stringify({ IsAnnual: isAnnual, IdAgent: idAgent, AddSslCertificate: addSslCertificate })
			});
			result = await res.json();
		}

		return NextResponse.json({
			data: {
				subscriptionId:            result?.data?.SubscriptionId ?? result?.data?.subscriptionId ?? null,
				paymentIntentClientSecret: result?.data?.PaymentIntentClientSecret ?? result?.data?.paymentIntentClientSecret ?? null,
				isSingleInvoiceSubscription: !!brokerSubId
			}
		});
	} catch (error) {
		console.error("stripepayments/activateAgentWebsiteSubscription error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
