import { NextRequest, NextResponse } from "next/server";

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

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({ success: true, data: responseData });
		}

		const errorResponse = await responseBE.json();
		return NextResponse.json({ success: false, error: errorResponse }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetWebsiteAssociations error:", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
