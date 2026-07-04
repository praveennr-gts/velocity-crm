import { NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

export async function POST() {
	try {
		const session = await getSession();
		const token = (session?.user as any)?.token as string | undefined;
		if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

		const endpoint = process.env.VELOCITY_API_ENDPOINT;
		const res  = await fetch(`${endpoint}/api/stripe/setup-intent`, {
			method:  "POST",
			headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
			body:    "{}"
		});
		const raw = await res.json();

		// Map ClientSecret to setupItentClientSecret (legacy typo preserved for FE compatibility)
		return NextResponse.json({
			data: {
				setupItentClientSecret: raw?.data?.ClientSecret ?? null,
				setupIntentId:          raw?.data?.SetupIntentId ?? null
			}
		});
	} catch (error) {
		console.error("stripepayments/createSetupIntent error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
