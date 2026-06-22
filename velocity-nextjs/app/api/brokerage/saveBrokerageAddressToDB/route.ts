import { NextResponse } from "next/server";

// saveBrokerageAddressToDB originally wrote to the legacy .NET FedAuth-gated endpoint.
// That endpoint is not available in Velocity. The admin API PUT /api/Broker (updateBroker)
// persists all broker data including address, so this step is a no-op here.
export async function POST() {
	return NextResponse.json({ success: true, data: null });
}
