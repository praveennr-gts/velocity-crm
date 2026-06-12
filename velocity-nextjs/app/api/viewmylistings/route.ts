// Replaced by the listings module which reads from Elasticsearch via .NET API.
import { NextResponse } from "next/server";

export async function POST() {
	return NextResponse.json({ success: true, Data: { listings: [], totalCount: 0 } });
}
