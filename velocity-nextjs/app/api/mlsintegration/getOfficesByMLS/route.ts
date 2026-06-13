import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const idMls       = requestBody.IdMls       ?? requestBody.idMls       ?? "";
		const searchTerm  = requestBody.SearchTerm  ?? requestBody.searchTerm  ?? "";
		const searchValue = requestBody.SearchValue ?? requestBody.searchValue ?? "";

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/Office/GetOfficesByMLS?IdMls=${idMls}&SearchTerm=${encodeURIComponent(searchTerm)}&SearchValue=${encodeURIComponent(searchValue)}`,
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({ success: true, data: responseData });
		}

		const errorResponse = await responseBE.json();
		return NextResponse.json({ success: false, error: errorResponse }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration GetOfficesByMLS error:", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
