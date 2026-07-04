import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
	try {
		const session = await getSession();
		const token = (session?.user as any)?.token as string | undefined;
		if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

		const body     = await req.json();
		const endpoint = process.env.VELOCITY_API_ENDPOINT;

		const res = await fetch(`${endpoint}/api/stripe/payment-intent/status-update`, {
			method:  "POST",
			headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
			body:    JSON.stringify({
				SubscriptionId: body.subscriptionId ?? body.SubscriptionId,
				IdAgent:        body.idAgent ?? body.IdAgent ?? null,
				IdListing:      body.idListing ?? body.IdListing ?? null
			})
		});

		const raw = await res.json();
		return NextResponse.json({ data: raw?.data ?? raw });
	} catch (error) {
		console.error("stripepayments/getPaymentStatus error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
