import { NextResponse } from "next/server";
// Stubbed — Support module backend not yet migrated to our .NET API.
export async function POST() {
	return NextResponse.json({ success: true, data: null, items: [], total: 0 });
}
export async function GET() {
	return NextResponse.json({ success: true, data: null, items: [], total: 0 });
}