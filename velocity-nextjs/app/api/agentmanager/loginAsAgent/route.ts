import { NextResponse } from "next/server";

// loginAsAgent is skipped for now — button shown in UI but no action wired.
export async function POST() {
	return NextResponse.json({ success: false, error: "Not implemented" }, { status: 501 });
}
