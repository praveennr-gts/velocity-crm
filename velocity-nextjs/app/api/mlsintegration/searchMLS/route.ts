import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
	try {
		const requestBody = await req.json();
		const searchTerm = requestBody.searchTerm ?? requestBody.SearchTerm ?? "";

		const responseBE = await fetch(
			`${process.env.ADMIN_API_ENDPOINT}/api/MLS/Search?searchTerm=${encodeURIComponent(searchTerm)}`,
		);

		if (responseBE.ok) {
			const responseData = await responseBE.json();
			return NextResponse.json({ success: true, data: responseData });
		}

		const errorResponse = await responseBE.json();
		return NextResponse.json({ success: false, error: errorResponse }, { status: responseBE.status });
	} catch (error) {
		console.log("API MlsIntegration SearchMLS error:", error);
		return NextResponse.json({ success: false, error: error }, { status: 500 });
	}
}
