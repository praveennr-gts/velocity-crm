import { NextResponse } from "next/server";

// GetBrokerWebsites was a legacy CRM backend action (MISC handler).
// No equivalent admin API endpoint exists; this feature is MLS-coordinator-only
// and requires the legacy backend. Return empty list so the UI degrades gracefully.
export async function POST() {
	return NextResponse.json({ success: true, data: { Data: { Websites: [] } } });
}
