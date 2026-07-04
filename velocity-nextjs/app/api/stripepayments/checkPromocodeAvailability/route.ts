import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST(req: NextRequest) {
	try {
		const session = await getSession();
		const token = (session?.user as any)?.token as string | undefined;
		if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

		const body     = await req.json();
		const code     = body.promocode ?? body.promoCode ?? body.code ?? "";
		const endpoint = process.env.VELOCITY_API_ENDPOINT;

		const res = await fetch(`${endpoint}/api/stripe/promo-codes/${encodeURIComponent(code)}`, {
			headers: { Authorization: `Bearer ${token}` },
			cache:   "no-store"
		});

		const raw = await res.json();
		return NextResponse.json({ success: raw?.status ?? false, data: raw?.data ?? null });
	} catch (error) {
		console.error("stripepayments/checkPromocodeAvailability error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
