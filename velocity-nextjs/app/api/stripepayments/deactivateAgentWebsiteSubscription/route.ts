import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
	try {
		const session = await getSession();
		const token = (session?.user as any)?.token as string | undefined;
		if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

		const body       = await req.json();
		const idAgent    = body.idAgent ?? body.IdAgent ?? "";
		const endpoint   = process.env.VELOCITY_API_ENDPOINT;
		const authHeaders = { Authorization: `Bearer ${token}` };

		// Find broker's active subscription to remove the agent line item from
		const brokerRes  = await fetch(`${endpoint}/api/stripe/subscriptions/broker`, { headers: authHeaders, cache: "no-store" });
		const brokerData = await brokerRes.json();
		const brokerSubId: string | null = brokerData?.subscriptionId ?? null;

		if (brokerSubId && idAgent) {
			const res = await fetch(`${endpoint}/api/stripe/broker-subscriptions/${brokerSubId}/agents/${encodeURIComponent(idAgent)}`, {
				method:  "DELETE",
				headers: authHeaders
			});
			return NextResponse.json({ success: res.ok });
		}

		return NextResponse.json({ success: false, error: "No active broker subscription found." }, { status: 400 });
	} catch (error) {
		console.error("stripepayments/deactivateAgentWebsiteSubscription error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
