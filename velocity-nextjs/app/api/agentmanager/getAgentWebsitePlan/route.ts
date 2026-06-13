import { NextResponse } from "next/server";

// getAgentWebsitePlan is skipped for now — agent website features deferred.
export async function POST() {
	return NextResponse.json({ success: false, error: "Not implemented" }, { status: 501 });
}
