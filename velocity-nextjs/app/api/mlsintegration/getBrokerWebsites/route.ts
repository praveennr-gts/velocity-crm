import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/api/auth/[...nextauth]/options";

async function proxyToOrganizations(token: string, q: string) {
    const endpoint = process.env.VELOCITY_API_ENDPOINT;
    const url = q
        ? `${endpoint}/api/organizations?q=${encodeURIComponent(q)}`
        : `${endpoint}/api/organizations`;
    const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
    });
    if (!res.ok) return NextResponse.json({ error: "Upstream error" }, { status: res.status });
    const raw = await res.json();
    // Normalise to the shape mlstable.tsx expects: { Data: { Websites: [{IdWebsite, ClientName}] } }
    const orgs: Array<any> = Array.isArray(raw) ? raw : (raw.data ?? []);
    const websites = orgs.map((o) => ({ IdWebsite: o.idWebsite ?? o.idwebsite ?? o.id_website, ClientName: o.name ?? o.Name }));
    return NextResponse.json({ success: true, data: { Data: { Websites: websites } } });
}

// GET /api/mlsintegration/getBrokerWebsites?q=anne  (direct fetch)
export async function GET(req: NextRequest) {
    const session = await getSession();
    const token = (session?.user as any)?.token as string | undefined;
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const q = req.nextUrl.searchParams.get("q") ?? "";
    return proxyToOrganizations(token, q);
}

// POST /api/mlsintegration/getBrokerWebsites  body: { keyword }  (used by mlstable.tsx)
export async function POST(req: NextRequest) {
    const session = await getSession();
    const token = (session?.user as any)?.token as string | undefined;
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    let keyword = "";
    try {
        const body = await req.json();
        keyword = body?.keyword ?? "";
    } catch { /* empty body */ }
    return proxyToOrganizations(token, keyword);
}
