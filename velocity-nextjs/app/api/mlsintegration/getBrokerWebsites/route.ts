import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

// GET /api/mlsintegration/getBrokerWebsites?q=anne
// mls-coordinator only — proxies to .NET GET /api/organizations
export async function GET(req: NextRequest) {
    const session = await getSession();
    const token   = (session?.user as any)?.token as string | undefined;
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const q        = req.nextUrl.searchParams.get("q") ?? "";
    const endpoint = process.env.VELOCITY_API_ENDPOINT;
    const url      = q
        ? `${endpoint}/api/organizations?q=${encodeURIComponent(q)}`
        : `${endpoint}/api/organizations`;

    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        cache:   "no-store",
    });

    if (!res.ok) return NextResponse.json({ error: "Upstream error" }, { status: res.status });

    const data = await res.json();
    return NextResponse.json({ success: true, data });
}
