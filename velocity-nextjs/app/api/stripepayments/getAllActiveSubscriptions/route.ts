import { NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function GET() {
	try {
		const session = await getSession();
		const token = (session?.user as any)?.token as string | undefined;
		if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

		const endpoint = process.env.VELOCITY_API_ENDPOINT;
		const res  = await fetch(`${endpoint}/api/stripe/subscriptions`, {
			headers: { Authorization: `Bearer ${token}` },
			cache:   "no-store"
		});
		const raw = await res.json();
		return NextResponse.json({ success: true, data: raw?.data ?? null });
	} catch (error) {
		console.error("stripepayments/getAllActiveSubscriptions error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}

export const POST = GET;
