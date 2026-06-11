import { NextResponse } from "next/server";
// Stubbed — data now comes from JWT session (providers.tsx).
export async function POST() {
	return NextResponse.json({"success": true});
}
export async function GET() {
	return NextResponse.json({"success": true});
}