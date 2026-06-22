import { NextResponse } from "next/server";

// markBrokerSettingsCompleted originally hit the legacy .NET FedAuth-gated endpoint.
// That endpoint is not available in Velocity. Admin API save covers this implicitly.
export async function POST() {
	return NextResponse.json({ success: true, data: null });
}
