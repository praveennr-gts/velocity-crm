import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const idWebsite = requestBody.idWebsite ?? requestBody.IdWebsite ?? "";
		const idMls     = requestBody.idMls     ?? requestBody.IdMls     ?? "";
		const sortBy    = requestBody.sortBy    ?? requestBody.SortBy    ?? "";
		const sortOrder = requestBody.sortOrder ?? requestBody.SortOrder ?? "";

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Office/GetOfficesByMlsAndWebsite?IdWebsite=${idWebsite}&IdMls=${idMls}&SortBy=${encodeURIComponent(sortBy)}&SortOrder=${encodeURIComponent(sortOrder)}`,
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({ success: true, data: responseData });
		}

		const errorResponse = await responseBE.json();
		return NextResponse.json({ success: false, error: errorResponse }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetOfficesByMlsAndWebsite error:", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
