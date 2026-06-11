import { NextResponse } from "next/server";
// Stubbed — data now comes from JWT session (providers.tsx).
export async function POST() {
	return NextResponse.json({"success": true, "data": null});
}
export async function GET() {
	return NextResponse.json({"success": true, "data": null});
}