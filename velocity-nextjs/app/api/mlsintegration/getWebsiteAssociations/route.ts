import { NextRequest, NextResponse } from "next/server";

async function parseBody(res: Response): Promise<unknown> {
	const text = await res.text();
	try { return JSON.parse(text); } catch { return text; }
}

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();

		const params = new URLSearchParams({
			IdApprovalStatus: String(requestBody.IdApprovalStatus ?? 3),
			SortBy:           requestBody.SortBy    ?? "WebsiteName",
			SortOrder:        requestBody.SortOrder ?? "asc",
			PageNumber:       String(requestBody.PageNumber ?? 1),
			PageSize:         String(requestBody.PageSize   ?? 500),
		});

		if (requestBody.IdWebsite) params.set("IdWebsite", String(requestBody.IdWebsite));
		if (requestBody.MLSName)   params.set("MLSName",   requestBody.MLSName);

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/GetWebsiteAssociations?${params.toString()}`,
		);

		const body = await parseBody(responseBE);
		if (responseBE.ok) return NextResponse.json({ success: true, data: body });

		console.log("API MlsIntegration GetWebsiteAssociations — admin API", responseBE.status, ":", body);
		return NextResponse.json({ success: false, error: body }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetWebsiteAssociations error:", error);
		return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
	}
}
